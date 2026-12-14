#include <iostream>
#include <string>
#include <sstream>
#include <vector>
#include <queue>
#include <mutex>
#include <condition_variable>
#include <thread>
#include <atomic>
#include <chrono>
#include <cstdlib>
#include <cstring>
#include <sys/stat.h>
#include "libmtp.h"

static std::atomic<bool> g_cancel_transfer{false};
static std::atomic<bool> g_running{true};
static std::mutex g_queue_mtx;
static std::condition_variable g_queue_cv;
static std::queue<std::string> g_cmd_queue;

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
    if (g_cancel_transfer.load()) {
        return 1; // Прерываем передачу в libmtp без закрытия USB-сессии
    }

    static auto last_emit = std::chrono::steady_clock::now() - std::chrono::seconds(1);
    auto now = std::chrono::steady_clock::now();
    auto diff_ms = std::chrono::duration_cast<std::chrono::milliseconds>(now - last_emit).count();

    if (sent == 0 || sent >= total || diff_ms >= 150) {
        last_emit = now;
        int pct = (total > 0) ? (int)((sent * 100ULL) / total) : 0;
        std::cout << "{\"event\":\"progress\",\"sent\":" << sent
                  << ",\"total\":" << total
                  << ",\"percent\":" << pct << "}" << std::endl;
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

    // Отдельный поток чтения stdin позволяет поймать команду "cancel" во время скачивания/загрузки
    std::thread reader_thread([]() {
        std::string line;
        while (std::getline(std::cin, line)) {
            if (line.empty()) continue;
            if (line == "cancel") {
                g_cancel_transfer.store(true);
                continue;
            }
            {
                std::lock_guard<std::mutex> lock(g_queue_mtx);
                g_cmd_queue.push(line);
            }
            g_queue_cv.notify_one();
            if (line == "quit" || line == "exit") break;
        }
        g_running.store(false);
        g_queue_cv.notify_all();
    });

    while (true) {
        std::string line;
        {
            std::unique_lock<std::mutex> lock(g_queue_mtx);
            g_queue_cv.wait(lock, []() { return !g_cmd_queue.empty() || !g_running.load(); });
            if (g_cmd_queue.empty() && !g_running.load()) break;
            line = g_cmd_queue.front();
            g_cmd_queue.pop();
        }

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
               else if (cmd == "get" && args.size() >= 3) {
            g_cancel_transfer.store(false);
            uint32_t id = (uint32_t)std::stoul(args[1]);
            std::string dest = args[2];
            uint64_t total_size = (args.size() >= 4) ? std::stoull(args[3]) : 0;

            FILE* fp = fopen(dest.c_str(), "wb");
            if (!fp) {
                std::cout << "{\"event\":\"error\",\"cmd\":\"get\",\"message\":\"Не удалось создать файл на Mac\"}" << std::endl;
                continue;
            }

            const uint32_t CHUNK_SIZE = 4 * 1024 * 1024; // 4 МБ за один USB-запрос
            uint64_t offset = 0;
            bool ok = true;
            bool fallback_needed = false;

            while (true) {
                if (g_cancel_transfer.load()) {
                    ok = false;
                    break;
                }

                uint32_t to_read = CHUNK_SIZE;
                if (total_size > 0 && offset + to_read > total_size) {
                    to_read = (uint32_t)(total_size - offset);
                }
                if (total_size > 0 && to_read == 0) {
                    break;
                }

                unsigned char* chunk = nullptr;
                unsigned int actual = 0;
                int ret = LIBMTP_GetPartialObject(device, id, offset, to_read, &chunk, &actual);

                if (ret != 0) {
                    if (chunk) free(chunk);
                    LIBMTP_Clear_Errorstack(device);
                    if (offset == 0) {
                        fallback_needed = true;
                    } else {
                        ok = false;
                    }
                    break;
                }

                if (actual > 0 && chunk) {
                    size_t written = fwrite(chunk, 1, actual, fp);
                    free(chunk);
                    if (written != actual) {
                        ok = false;
                        break;
                    }
                    offset += actual;
                    progress_callback(offset, total_size > 0 ? total_size : offset, nullptr);
                } else {
                    if (chunk) free(chunk);
                    break;
                }

                if (total_size > 0 && offset >= total_size) {
                    break;
                }
                if (actual < to_read) {
                    break;
                }
            }

            fclose(fp);

            if (fallback_needed) {
                int ret = LIBMTP_Get_File_To_File(device, id, dest.c_str(), progress_callback, nullptr);
                ok = (ret == 0);
            }

            if (g_cancel_transfer.load()) {
                std::remove(dest.c_str());
                std::cout << "{\"event\":\"canceled\",\"cmd\":\"get\",\"id\":" << id << "}" << std::endl;
            } else if (ok) {
                std::cout << "{\"event\":\"done\",\"cmd\":\"get\",\"id\":" << id << "}" << std::endl;
            } else {
                std::remove(dest.c_str());
                std::cout << "{\"event\":\"error\",\"cmd\":\"get\",\"message\":\"Ошибка скачивания файла (обрыв USB или ошибка чтения)\"}" << std::endl;
            }
        }
        else if (cmd == "put" && args.size() >= 3) {
            g_cancel_transfer.store(false);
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

            if (g_cancel_transfer.load()) {
                if (new_id > 0) LIBMTP_Delete_Object(device, new_id); // Удаляем битый недозалитый файл на телефоне
                std::cout << "{\"event\":\"canceled\",\"cmd\":\"put\"}" << std::endl;
            } else if (ret == 0) {
                std::cout << "{\"event\":\"done\",\"cmd\":\"put\",\"id\":" << new_id << "}" << std::endl;
            } else {
                std::cout << "{\"event\":\"error\",\"cmd\":\"put\",\"message\":\"Ошибка отправки файла на телефон (проверьте свободное место и формат памяти)\"}" << std::endl;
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
        else {
            std::cout << "{\"event\":\"error\",\"message\":\"Неизвестная команда\"}" << std::endl;
        }
    }

    if (reader_thread.joinable()) reader_thread.detach();
    LIBMTP_Release_Device(device);
    return 0;
}
