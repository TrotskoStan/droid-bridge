#ifndef LIBMTP_MINIMAL_H
#define LIBMTP_MINIMAL_H

#include <stdint.h>
#include <time.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef enum {
    LIBMTP_FILETYPE_FOLDER = 0,
    LIBMTP_FILETYPE_UNKNOWN = 44
} LIBMTP_filetype_t;

typedef struct LIBMTP_device_entry_struct {
    char *vendor;
    uint16_t vendor_id;
    char *product;
    uint16_t product_id;
    uint32_t device_flags;
} LIBMTP_device_entry_t;

typedef struct LIBMTP_raw_device_struct {
    LIBMTP_device_entry_t device_entry;
    uint32_t bus_location;
    uint8_t devnum;
} LIBMTP_raw_device_t;

typedef struct LIBMTP_devicestorage_struct {
    uint32_t id;
    uint16_t StorageType;
    uint16_t FilesystemType;
    uint16_t AccessCapability;
    uint64_t MaxCapacity;
    uint64_t FreeSpaceInBytes;
    uint64_t FreeSpaceInObjects;
    char *StorageDescription;
    char *VolumeIdentifier;
    struct LIBMTP_devicestorage_struct *next;
    struct LIBMTP_devicestorage_struct *prev;
} LIBMTP_devicestorage_t;

typedef struct LIBMTP_mtpdevice_struct {
    uint8_t object_bitsize;
    void *params;
    void *usbinfo;
    LIBMTP_devicestorage_t *storage;
    void *errorstack;
    uint8_t maximum_battery_level;
    uint32_t default_music_folder;
    uint32_t default_playlist_folder;
    uint32_t default_picture_folder;
    uint32_t default_video_folder;
    uint32_t default_organizer_folder;
    uint32_t default_zencast_folder;
    uint32_t default_album_folder;
    uint32_t default_text_folder;
    void *cd;
    void *extensions;
    int cached;
    struct LIBMTP_mtpdevice_struct *next;
} LIBMTP_mtpdevice_t;

typedef struct LIBMTP_file_struct {
    uint32_t item_id;
    uint32_t parent_id;
    uint32_t storage_id;
    char *filename;
    uint64_t filesize;
    time_t modificationdate;
    LIBMTP_filetype_t filetype;
    struct LIBMTP_file_struct *next;
} LIBMTP_file_t;

typedef int (*LIBMTP_progressfunc_t)(uint64_t const sent, uint64_t const total, void const * const data);
typedef enum {
    LIBMTP_ERROR_NONE = 0
} LIBMTP_error_number_t;

void LIBMTP_Init(void);
LIBMTP_error_number_t LIBMTP_Detect_Raw_Devices(LIBMTP_raw_device_t **devices, int *numdevs);
LIBMTP_mtpdevice_t *LIBMTP_Open_Raw_Device_Uncached(LIBMTP_raw_device_t *rawdevice);
void LIBMTP_Release_Device(LIBMTP_mtpdevice_t *device);
int LIBMTP_Get_Storage(LIBMTP_mtpdevice_t *device, int const sortby);
char *LIBMTP_Get_Friendlyname(LIBMTP_mtpdevice_t *device);
char *LIBMTP_Get_Modelname(LIBMTP_mtpdevice_t *device);

LIBMTP_file_t *LIBMTP_Get_Files_And_Folders(LIBMTP_mtpdevice_t *device, uint32_t const storage, uint32_t const parent);
void LIBMTP_destroy_file_t(LIBMTP_file_t *file);
LIBMTP_file_t *LIBMTP_new_file_t(void);

int LIBMTP_Get_File_To_File(LIBMTP_mtpdevice_t *device, uint32_t id, char const * const path, LIBMTP_progressfunc_t const callback, void const * const data);
int LIBMTP_Get_Thumbnail(LIBMTP_mtpdevice_t *device, uint32_t const id, unsigned char **data, unsigned int *size);
int LIBMTP_GetPartialObject(LIBMTP_mtpdevice_t *device, uint32_t const id, uint64_t offset, uint32_t maxbytes, unsigned char **data, unsigned int *size);
void LIBMTP_Dump_Errorstack(LIBMTP_mtpdevice_t *device);
void LIBMTP_Clear_Errorstack(LIBMTP_mtpdevice_t *device);
int LIBMTP_Send_File_From_File(LIBMTP_mtpdevice_t *device, char const * const path, LIBMTP_file_t * const filedata, LIBMTP_progressfunc_t const callback, void const * const data);
uint32_t LIBMTP_Create_Folder(LIBMTP_mtpdevice_t *device, char *name, uint32_t parent_id, uint32_t storage_id);
int LIBMTP_Delete_Object(LIBMTP_mtpdevice_t *device, uint32_t object_id);
int LIBMTP_Set_File_Name(LIBMTP_mtpdevice_t *device, LIBMTP_file_t *file, const char *newname);
int LIBMTP_Set_Folder_Name(LIBMTP_mtpdevice_t *device, uint32_t folder_id, const char *newname);

#ifdef __cplusplus
}
#endif
#endif
