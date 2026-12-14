#include <iostream>
#include <string>
#include <sstream>
#include <vector>
#include <cstdlib>
#include <cstring>
#include <sys/stat.h>
#include "libmtp.h"

static std::string escape_json(const char* s) {
    if (!s) return "";
    std::string res;
    for (const char* p = s; *p; ++p) {
        switch (*p) {
            case '"': res += "\\\""; break;
            case '\\': res += "\\\\"; break;
            case '\b': res += "\\b"; break;
            case '\f': res += "\\f"; break;
            case '\n': res += "\\n"; break;
            case '\r': res += "\\r"; break;
            case '\t': res += "\\t"; break;
            default: res += *p; break;
        }
    }
    return res;
}

static std::string base64_encode(const unsigned char* data, size_t len) {
    static const char* chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string out;
    out.reserve(((len + 2) / 3) * 4);
    for (size_t i = 0; i < len; i += 3) {
        uint32_t val = (data[i] << 16) + ((i + 1 < len) ? (data[i + 1] << 8) : 0) + ((i + 2 < len) ? data[i + 2] : 0);
        out.push_back(chars[(val >> 18) & 0x3F]);
        out.push_back(chars[(val >> 12) & 0x3F]);
        out.push_back((i + 1 < len) ? chars[(val >> 6) & 0x3F] : '=');
        out.push_back((i + 2 < len) ? chars[val & 0x3F] : '=');
    }
    return out;
}

static int progress_callback(uint64_t const sent, uint64_t const total, void const * const data) {
    static int last_pct = -1;
    int pct = (total > 0) ? (int)((sent * 100) / total) : 0;
    if (pct != last_pct || sent == total) {
        last_pct = pct;
        std::cout << "{\"event\":\"progress\",\"sent\":" << sent << ",\"total\":" << total << ",\"percent\":" << pct << "}" << std::endl;
    }
    return 0;
}

static std::vector<std::string> split_args(const std::string& line) {
    std::vector<std::string> args;
    std::string current;
    bool in_quotes = false;
    for (size_t i = 0; i < line.size(); ++i) {
        char c = line[i];
        if (c == '"') {
            in_quotes = !in_quotes;
        } else if (c == ' ' && !in_quotes) {
            if (!current.empty()) {
                args.push_back(current);
                current.clear();
            }
        } else {
            current += c;
        }
    }
    if (!current.empty()) args.push_back(current);
    return args;
}

int main() {
    std::ios::sync_with_stdio(true);
    LIBMTP_Init();

    LIBMTP_raw_device_t *rawdevices = nullptr;
    int numdevs = 0;

    if (LIBMTP_Detect_Raw_Devices(&rawdevices, &numdevs) != LIBMTP_ERROR_NONE || numdevs <= 0) {
        std::cout << "{\"event\":\"error\",\"message\":\"Телефон не найден по USB\"}" << std::endl;
        return 1;
    }

    LIBMTP_mtpdevice_t *device = LIBMTP_Open_Raw_Device_Uncached(&rawdevices[0]);
    free(rawdevices);

    if (!device) {
        std::cout << "{\"event\":\"error\",\"message\":\"Не удалось открыть MTP-сессию (порт занят или экран заблокирован)\"}" << std::endl;
        return 1;
    }

    LIBMTP_Get_Storage(device, 0);
    char* model = LIBMTP_Get_Modelname(device);
    char* friendly = LIBMTP_Get_Friendlyname(device);

    uint32_t default_storage = device->storage ? device->storage->id : 0;

    std::cout << "{\"event\":\"ready\",\"model\":\"" << escape_json(model)
              << "\",\"name\":\"" << escape_json(friendly)
              << "\",\"storages\":[";

    LIBMTP_devicestorage_t *st = device->storage;
    bool first_st = true;
    while (st) {
        if (!first_st) std::cout << ",";
        first_st = false;
        const char* desc = (st->StorageDescription && strlen(st->StorageDescription) > 0)
            ? st->StorageDescription
            : (st->VolumeIdentifier ? st->VolumeIdentifier : "Storage");
        std::cout << "{\"id\":" << st->id
                  << ",\"name\":\"" << escape_json(desc) << "\""
                  << ",\"totalSpace\":" << st->MaxCapacity
                  << ",\"freeSpace\":" << st->FreeSpaceInBytes << "}";
        st = st->next;
    }
    std::cout << "]}" << std::endl;

    if (model) free(model);
    if (friendly) free(friendly);

    std::string line;
    while (std::getline(std::cin, line)) {
        if (line.empty()) continue;
        auto args = split_args(line);
        if (args.empty()) continue;
        std::string cmd = args[0];

        if (cmd == "quit" || cmd == "exit") {
            break;
        }
        else if (cmd == "ls") {
            uint32_t parent_id = (args.size() > 1 && args[1] != "0") ? (uint32_t)std::stoul(args[1]) : 0xffffffff;
            uint32_t storage_id = (args.size() > 2) ? (uint32_t)std::stoul(args[2]) : default_storage;

            LIBMTP_file_t *files = LIBMTP_Get_Files_And_Folders(device, storage_id, parent_id);
            std::cout << "{\"event\":\"ls\",\"parentId\":" << parent_id << ",\"storageId\":" << storage_id << ",\"items\":[";
            bool first = true;
            LIBMTP_file_t *cur = files;
            while (cur) {
                if (!first) std::cout << ",";
                first = false;
                bool is_dir = (cur->filetype == LIBMTP_FILETYPE_FOLDER);
                std::cout << "{\"id\":" << cur->item_id
                          << ",\"parentId\":" << cur->parent_id
                          << ",\"name\":\"" << escape_json(cur->filename) << "\""
                          << ",\"isDir\":" << (is_dir ? "true" : "false")
                          << ",\"size\":" << cur->filesize
                          << ",\"mtime\":" << cur->modificationdate << "}";
                LIBMTP_file_t *next = cur->next;
                LIBMTP_destroy_file_t(cur);
                cur = next;
            }
            std::cout << "]}" << std::endl;
        }
        else if (cmd == "get" && args.size() >= 3) {
            uint32_t id = (uint32_t)std::stoul(args[1]);
            std::string dest = args[2];
            int ret = LIBMTP_Get_File_To_File(device, id, dest.c_str(), progress_callback, nullptr);
            if (ret == 0) {
                std::cout << "{\"event\":\"done\",\"cmd\":\"get\",\"id\":" << id << "}" << std::endl;
            } else {
                std::cout << "{\"event\":\"error\",\"cmd\":\"get\",\"message\":\"Ошибка скачивания файла\"}" << std::endl;
            }
        }
        else if (cmd == "put" && args.size() >= 3) {
            std::string src = args[1];
            uint32_t parent_id = (args[2] != "0") ? (uint32_t)std::stoul(args[2]) : 0xffffffff;
            uint32_t storage_id = (args.size() >= 4) ? (uint32_t)std::stoul(args[3]) : default_storage;

            struct stat st_file;
            if (stat(src.c_str(), &st_file) != 0) {
                std::cout << "{\"event\":\"error\",\"cmd\":\"put\",\"message\":\"Локальный файл не найден\"}" << std::endl;
                continue;
            }
            size_t slash = src.find_last_of('/');
            std::string fname = (slash == std::string::npos) ? src : src.substr(slash + 1);

            LIBMTP_file_t *meta = LIBMTP_new_file_t();
            meta->filename = strdup(fname.c_str());
            meta->filesize = (uint64_t)st_file.st_size;
            meta->parent_id = parent_id;
            meta->storage_id = storage_id;
            meta->filetype = LIBMTP_FILETYPE_UNKNOWN;

            int ret = LIBMTP_Send_File_From_File(device, src.c_str(), meta, progress_callback, nullptr);
            uint32_t new_id = meta->item_id;
            LIBMTP_destroy_file_t(meta);

            if (ret == 0) {
                std::cout << "{\"event\":\"done\",\"cmd\":\"put\",\"id\":" << new_id << "}" << std::endl;
            } else {
                std::cout << "{\"event\":\"error\",\"cmd\":\"put\",\"message\":\"Ошибка отправки файла на телефон\"}" << std::endl;
            }
        }
        else if (cmd == "mkdir" && args.size() >= 3) {
            std::string name = args[1];
            uint32_t parent_id = (args[2] != "0") ? (uint32_t)std::stoul(args[2]) : 0xffffffff;
            uint32_t storage_id = (args.size() >= 4) ? (uint32_t)std::stoul(args[3]) : default_storage;

            char* cname = strdup(name.c_str());
            uint32_t new_id = LIBMTP_Create_Folder(device, cname, parent_id, storage_id);
            free(cname);
            if (new_id > 0) {
                std::cout << "{\"event\":\"done\",\"cmd\":\"mkdir\",\"id\":" << new_id << "}" << std::endl;
            } else {
                std::cout << "{\"event\":\"error\",\"cmd\":\"mkdir\",\"message\":\"Не удалось создать папку\"}" << std::endl;
            }
        }
        else if (cmd == "rm" && args.size() >= 2) {
            uint32_t id = (uint32_t)std::stoul(args[1]);
            int ret = LIBMTP_Delete_Object(device, id);
            if (ret == 0) {
                std::cout << "{\"event\":\"done\",\"cmd\":\"rm\",\"id\":" << id << "}" << std::endl;
            } else {
                std::cout << "{\"event\":\"error\",\"cmd\":\"rm\",\"message\":\"Не удалось удалить объект\"}" << std::endl;
            }
        }
        else if (cmd == "rename" && args.size() >= 3) {
            uint32_t id = (uint32_t)std::stoul(args[1]);
            std::string newname = args[2];
            int ret = LIBMTP_Set_Folder_Name(device, id, newname.c_str());
            if (ret != 0) {
                LIBMTP_file_t *f = LIBMTP_new_file_t();
                f->item_id = id;
                ret = LIBMTP_Set_File_Name(device, f, newname.c_str());
                LIBMTP_destroy_file_t(f);
            }
            if (ret == 0) {
                std::cout << "{\"event\":\"done\",\"cmd\":\"rename\",\"id\":" << id << "}" << std::endl;
            } else {
                std::cout << "{\"event\":\"error\",\"cmd\":\"rename\",\"message\":\"Не удалось переименовать\"}" << std::endl;
            }
        }
        else if (cmd == "thumb" && args.size() >= 2) {
            uint32_t id = (uint32_t)std::stoul(args[1]);
            unsigned char *data = nullptr;
            unsigned int size = 0;
            int ret = LIBMTP_Get_Thumbnail(device, id, &data, &size);
            if (ret == 0 && data && size > 0) {
                std::string b64 = base64_encode(data, size);
                free(data);
                std::cout << "{\"event\":\"thumb\",\"id\":" << id << ",\"data\":\"" << b64 << "\"}" << std::endl;
            } else {
                if (data) free(data);
                std::cout << "{\"event\":\"thumb\",\"id\":" << id << ",\"data\":\"\"}" << std::endl;
            }
        }
        else {
            std::cout << "{\"event\":\"error\",\"message\":\"Неизвестная команда\"}" << std::endl;
        }
    }

    LIBMTP_Release_Device(device);
    return 0;
}
