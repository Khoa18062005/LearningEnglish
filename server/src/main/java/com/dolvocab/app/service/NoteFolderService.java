package com.dolvocab.app.service;

import com.dolvocab.app.dto.request.FolderDeleteMode;
import com.dolvocab.app.dto.request.NoteFolderRequest;
import com.dolvocab.app.dto.response.DeleteResultResponse;
import com.dolvocab.app.dto.response.NoteFolderResponse;

import java.util.List;

public interface NoteFolderService {
    List<NoteFolderResponse> getAllFolders();
    NoteFolderResponse getFolderById(String id);
    NoteFolderResponse createFolder(NoteFolderRequest request);
    NoteFolderResponse updateFolder(String id, NoteFolderRequest request);
    DeleteResultResponse deleteFolder(String id, FolderDeleteMode mode);
    void reorderFolders(List<String> folderIds);
}
