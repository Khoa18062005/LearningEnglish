package com.dolvocab.app.dto.request;

import com.fasterxml.jackson.annotation.JsonAlias;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReorderRequest {

    @NotNull(message = "Danh sách ID sắp xếp không được để trống")
    @Size(max = 500, message = "Danh sách sắp xếp tối đa 500 phần tử")
    @JsonAlias({"folderIds", "listIds"})
    private List<@NotBlank(message = "ID không được để trống") @Size(max = 64, message = "ID không hợp lệ") String> ids;
}
