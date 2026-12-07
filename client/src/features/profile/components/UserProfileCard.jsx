import React, { useState, useEffect, useRef } from 'react';
import DatePicker from '../../../components/DatePicker';
import SearchableSelect from '../../../components/SearchableSelect';
import { locationApi } from '../../../api/locationApi';
import { authApi } from '../../../api/authApi';
import AvatarCropModal from './AvatarCropModal';

/**
 * UserProfileCard: Hiển thị và chỉnh sửa trực tiếp (inline) thông tin cá nhân của học viên
 *
 * Bố cục:
 * - Trên cùng: Tiêu đề "Thông tin cá nhân" bên trái, nút "Chỉnh sửa" (hoặc "Hủy" / "Lưu" khi đang sửa) bên phải.
 * - Trung tâm: Avatar hình tròn (bấm để đổi ảnh khi đang chỉnh sửa).
 * - Bên dưới: Các trường thông tin (Họ tên, Email, Ngày sinh, Giới tính, Tỉnh/Thành phố, Phường/Xã, Ngày tạo tài khoản).
 */
export default function UserProfileCard({
  currentUser,
  onUpdateUser,
}) {
  const [copySuccess, setCopySuccess] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  // Draft state cho chế độ chỉnh sửa trực tiếp
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('MALE');
  const [avatar, setAvatar] = useState(null);
  const [pendingAvatarFile, setPendingAvatarFile] = useState(null);
  const [avatarRemoved, setAvatarRemoved] = useState(false);
  const [cropSourceFile, setCropSourceFile] = useState(null);

  const [selectedProvinceCode, setSelectedProvinceCode] = useState('');
  const [selectedProvinceName, setSelectedProvinceName] = useState('');
  const [selectedWardCode, setSelectedWardCode] = useState('');
  const [selectedWardName, setSelectedWardName] = useState('');

  const [provinces, setProvinces] = useState([]);
  const [wards, setWards] = useState([]);
  const [loadingProvinces, setLoadingProvinces] = useState(false);
  const [loadingWards, setLoadingWards] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const avatarInputRef = useRef(null);

  // Thông tin người dùng hiện tại (chế độ xem)
  const userData = {
    fullName: currentUser?.fullName || 'Người dùng',
    email: currentUser?.email || '',
    dateOfBirth: currentUser?.dateOfBirth || '',
    gender: currentUser?.gender || 'MALE',
    provinceName: currentUser?.provinceName || '',
    wardName: currentUser?.wardName || '',
    role: currentUser?.role || 'ROLE_USER',
    createdAt: currentUser?.createdAt || '',
    avatar: currentUser?.avatarUrl || currentUser?.avatar || null,
  };

  // Khởi tạo giá trị draft từ currentUser khi bật chế độ chỉnh sửa
  const syncFormFromUser = (user) => {
    setFullName(user?.fullName || '');
    setDateOfBirth(user?.dateOfBirth ? String(user.dateOfBirth).split('T')[0] : '');
    setGender((user?.gender || 'MALE').toUpperCase());
    setAvatar(user?.avatarUrl || user?.avatar || null);
    setPendingAvatarFile(null);
    setAvatarRemoved(false);

    setSelectedProvinceCode(user?.provinceCode ? String(user.provinceCode) : '');
    setSelectedProvinceName(user?.provinceName || '');
    setSelectedWardCode(user?.wardCode ? String(user.wardCode) : '');
    setSelectedWardName(user?.wardName || '');

    setErrorMessage('');
    setIsSubmitting(false);
  };

  const handleStartEdit = () => {
    syncFormFromUser(currentUser);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    syncFormFromUser(currentUser);
    setIsEditing(false);
  };

  // Tải danh sách Tỉnh/Thành phố khi vào chế độ chỉnh sửa
  useEffect(() => {
    if (!isEditing) return;

    let isMounted = true;
    const fetchProvinces = async () => {
      setLoadingProvinces(true);
      try {
        const data = await locationApi.getProvinces();
        if (isMounted) {
          setProvinces(data);
          // Khớp mã tỉnh nếu user có provinceName nhưng chưa có provinceCode
          if (!currentUser?.provinceCode && currentUser?.provinceName) {
            const match = data.find(
              (p) => p.name.toLowerCase() === currentUser.provinceName.toLowerCase()
            );
            if (match) {
              setSelectedProvinceCode(String(match.code));
              setSelectedProvinceName(match.name);
            }
          }
        }
      } catch (err) {
        console.error('Không thể tải danh sách Tỉnh/Thành phố:', err);
      } finally {
        if (isMounted) setLoadingProvinces(false);
      }
    };

    fetchProvinces();
    return () => {
      isMounted = false;
    };
  }, [isEditing, currentUser]);

  // Tải danh sách Phường/Xã khi selectedProvinceCode thay đổi trong chế độ chỉnh sửa
  useEffect(() => {
    if (!isEditing || !selectedProvinceCode) {
      setWards([]);
      return;
    }

    let isMounted = true;
    const fetchWards = async () => {
      setLoadingWards(true);
      try {
        const data = await locationApi.getWardsByProvince(selectedProvinceCode);
        if (isMounted) {
          setWards(data);
          // Khớp mã phường xã nếu user có wardName nhưng chưa có wardCode
          if (!selectedWardCode && currentUser?.wardName) {
            const match = data.find(
              (w) => w.name.toLowerCase() === currentUser.wardName.toLowerCase()
            );
            if (match) {
              setSelectedWardCode(String(match.code));
              setSelectedWardName(match.name);
            }
          }
        }
      } catch (err) {
        console.error('Không thể tải danh sách Phường/Xã:', err);
      } finally {
        if (isMounted) setLoadingWards(false);
      }
    };

    fetchWards();
    return () => {
      isMounted = false;
    };
  }, [isEditing, selectedProvinceCode, currentUser]);

  const formatDate = (dateStr) => {
    if (!dateStr) return 'Chưa cập nhật';
    try {
      const parts = dateStr.toString().split('T')[0].split('-');
      if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  const getUserInitial = (name) => {
    if (!name || !name.trim()) return 'K';
    const parts = name.trim().split(' ');
    return parts[parts.length - 1].charAt(0).toUpperCase();
  };

  const handleCopyEmail = () => {
    navigator.clipboard?.writeText(userData.email);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  const handleAvatarFileChange = (e) => {
    const file = e.target.files?.[0];
    // Reset input để có thể chọn lại cùng 1 file nếu muốn
    e.target.value = '';
    if (!file) return;

    if (file.size > 20 * 1024 * 1024) {
      setErrorMessage('Dung lượng ảnh gốc tối đa là 20MB.');
      return;
    }
    if (!/^image\/(jpeg|jpg|png|webp|gif)$/i.test(file.type)) {
      setErrorMessage('Chỉ hỗ trợ định dạng ảnh JPG, PNG, WebP hoặc GIF.');
      return;
    }

    if (errorMessage) setErrorMessage('');
    // Mở khung căn chỉnh hình tròn để người dùng chọn chính xác vùng ảnh muốn hiển thị
    setCropSourceFile(file);
  };

  const handleConfirmCrop = (croppedFile, previewUrl) => {
    setCropSourceFile(null);
    setPendingAvatarFile(croppedFile);
    setAvatarRemoved(false);
    setAvatar(previewUrl);
    if (errorMessage) setErrorMessage('');
  };

  const handleProvinceSelect = (item) => {
    if (!item) {
      setSelectedProvinceCode('');
      setSelectedProvinceName('');
      setSelectedWardCode('');
      setSelectedWardName('');
      setWards([]);
      return;
    }
    setSelectedProvinceCode(String(item.code));
    setSelectedProvinceName(item.name);
    // Reset ward khi đổi tỉnh
    setSelectedWardCode('');
    setSelectedWardName('');
    if (errorMessage) setErrorMessage('');
  };

  const handleWardSelect = (item) => {
    if (!item) {
      setSelectedWardCode('');
      setSelectedWardName('');
      return;
    }
    setSelectedWardCode(String(item.code));
    setSelectedWardName(item.name);
    if (errorMessage) setErrorMessage('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    if (!cleanName) {
      setErrorMessage('Họ và tên không được để trống.');
      return;
    }

    if (!dateOfBirth) {
      setErrorMessage('Vui lòng chọn ngày sinh.');
      return;
    }

    if (selectedProvinceCode && !selectedWardCode) {
      setErrorMessage('Vui lòng chọn Phường / Xã tương ứng với Tỉnh / Thành phố.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');

    let cleanDob = dateOfBirth;
    if (typeof cleanDob === 'string' && cleanDob.includes('T')) {
      cleanDob = cleanDob.split('T')[0];
    }

    const payload = {
      fullName: cleanName,
      dateOfBirth: cleanDob,
      gender,
      provinceCode: selectedProvinceCode ? Number(selectedProvinceCode) : null,
      provinceName: selectedProvinceName || null,
      wardCode: selectedWardCode ? Number(selectedWardCode) : null,
      wardName: selectedWardName || null,
      addressDetail: currentUser?.addressDetail || null,
    };

    let updatedUser = {
      ...(currentUser || {}),
      ...payload,
      avatarUrl: currentUser?.avatarUrl || null,
      avatar: currentUser?.avatarUrl || currentUser?.avatar || null,
    };

    const token = localStorage.getItem('access_token');

    if (token) {
      try {
        const responseData = await authApi.updateProfile(payload);
        let savedUser = responseData?.data || responseData;

        // Upload ảnh đại diện lên Cloudinary CDN và lưu link HTTPS vào MongoDB
        if (pendingAvatarFile) {
          const avatarRes = await authApi.uploadAvatar(pendingAvatarFile);
          savedUser = avatarRes?.data || avatarRes || savedUser;
        } else if (avatarRemoved && (currentUser?.avatarUrl || currentUser?.avatar)) {
          const delRes = await authApi.deleteAvatar();
          savedUser = delRes?.data || delRes || savedUser;
        }

        if (savedUser && savedUser.email) {
          const resolvedAvatar = savedUser.avatarUrl || null;
          updatedUser = {
            ...updatedUser,
            ...savedUser,
            avatarUrl: resolvedAvatar,
            avatar: resolvedAvatar,
          };
        }
      } catch (err) {
        console.error('Lỗi khi cập nhật profile / avatar lên Backend:', err);
        setErrorMessage(
          err?.response?.data?.message ||
            err.message ||
            'Không thể lưu thông tin lên máy chủ. Vui lòng kiểm tra kết nối Backend.'
        );
        setIsSubmitting(false);
        return;
      }
    } else {
      updatedUser = {
        ...updatedUser,
        avatar,
        avatarUrl: avatar,
      };
    }

    setPendingAvatarFile(null);
    setAvatarRemoved(false);

    try {
      localStorage.setItem('current_user', JSON.stringify(updatedUser));
    } catch (err) {
      console.error('Lỗi lưu current_user vào localStorage:', err);
    }

    if (onUpdateUser) {
      onUpdateUser(updatedUser);
    }

    setIsSubmitting(false);
    setIsEditing(false);
  };

  const normalizedGender = (isEditing ? gender : userData.gender || 'MALE').toUpperCase();
  const displayAvatar = isEditing ? avatar : userData.avatar;
  const displayInitial = getUserInitial(isEditing ? fullName : userData.fullName);

  return (
    <form
      onSubmit={handleSubmit}
      className={`h-full bg-white rounded-2xl border shadow-[0_2px_12px_rgba(0,0,0,0.03)] p-5 flex flex-col justify-start relative overflow-visible group/card hover:shadow-md transition-all duration-200 ${
        isEditing
          ? 'border-crimson-primary/40 ring-2 ring-crimson-primary/10'
          : 'border-slate-200/90'
      }`}
    >
      <div>
        {/* Top Header Row: "Thông tin cá nhân" bên trái, nút thao tác bên phải */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 mb-2">
          <h2 className="font-headline text-base font-extrabold text-slate-900 tracking-tight">
            Thông tin cá nhân
          </h2>

          {!isEditing ? (
            <button
              type="button"
              onClick={handleStartEdit}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-crimson-primary hover:bg-surface-crimson-subtle transition-colors cursor-pointer border border-transparent hover:border-red-200"
              title="Chỉnh sửa thông tin cá nhân"
            >
              <span className="material-symbols-outlined text-[15px]">edit_note</span>
              <span>Chỉnh sửa</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={isSubmitting}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                title="Hủy chỉnh sửa"
              >
                <span>Hủy</span>
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold bg-crimson-primary hover:bg-crimson-dark text-white transition-all shadow-xs cursor-pointer disabled:opacity-60"
                title="Lưu thay đổi"
              >
                {isSubmitting ? (
                  <span className="material-symbols-outlined animate-spin text-[14px]">
                    progress_activity
                  </span>
                ) : (
                  <span className="material-symbols-outlined text-[14px]">check</span>
                )}
                <span>Lưu</span>
              </button>
            </div>
          )}
        </div>

        {/* Thông báo lỗi nếu có */}
        {isEditing && errorMessage && (
          <div className="mb-3 p-2.5 rounded-xl bg-red-50 border border-red-200 text-crimson-primary text-xs font-semibold flex items-center gap-2">
            <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
            <span>{errorMessage}</span>
          </div>
        )}

        {/* 1. TRÊN CÙNG: AVATAR HÌNH TRÒN TO ĐẸP */}
        <div className="flex flex-col items-center justify-center pt-3.5 pb-5 sm:pt-4 sm:pb-6 text-center">
          <div className="relative">
            <div
              onClick={() => {
                if (isEditing) {
                  avatarInputRef.current?.click();
                } else {
                  handleStartEdit();
                }
              }}
              className="relative group/avatar cursor-pointer transition-transform duration-200 hover:scale-105"
              title={isEditing ? 'Bấm để chọn ảnh đại diện mới' : 'Bấm để chỉnh sửa thông tin'}
            >
              {/* Vòng viền ngoài gradient to tròn */}
              <div className="w-24 h-24 rounded-full p-1 bg-gradient-to-tr from-crimson-primary via-rose-500 to-amber-400 shadow-lg shadow-red-500/20 ring-4 ring-rose-50 flex items-center justify-center">
                {displayAvatar ? (
                  <img
                    src={displayAvatar}
                    alt={isEditing ? fullName : userData.fullName}
                    className="w-full h-full rounded-full object-cover bg-white"
                  />
                ) : (
                  <div className="w-full h-full rounded-full bg-gradient-to-tr from-crimson-primary via-rose-600 to-red-500 text-white font-black text-3xl flex items-center justify-center shadow-inner select-none tracking-tight">
                    {displayInitial}
                  </div>
                )}
              </div>

              {/* Trạng thái trực tuyến (chế độ xem) hoặc biểu tượng máy ảnh (chế độ sửa) */}
              {!isEditing ? (
                <span
                  className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-emerald-500 border-2 border-white flex items-center justify-center shadow-sm"
                  title="Đang hoạt động"
                >
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                </span>
              ) : (
                <span
                  className="absolute bottom-0.5 right-0.5 w-7 h-7 rounded-full bg-crimson-primary text-white border-2 border-white flex items-center justify-center shadow-md"
                  title="Đổi ảnh đại diện"
                >
                  <span className="material-symbols-outlined text-[15px]">photo_camera</span>
                </span>
              )}

              {/* Hover overlay biểu tượng máy ảnh */}
              <div className="absolute inset-0 rounded-full bg-black/30 opacity-0 group-hover/avatar:opacity-100 transition-opacity flex items-center justify-center text-white backdrop-blur-[1px]">
                <span className="material-symbols-outlined text-[22px]">photo_camera</span>
              </div>
            </div>

            {/* Nút xóa ảnh khi đang chỉnh sửa và đã có ảnh */}
            {isEditing && avatar && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setAvatar(null);
                  setPendingAvatarFile(null);
                  setAvatarRemoved(true);
                }}
                className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-white text-crimson-primary border border-red-200 shadow-sm hover:bg-red-50 flex items-center justify-center transition-colors cursor-pointer"
                title="Xóa ảnh đại diện"
              >
                <span className="material-symbols-outlined text-[14px]">close</span>
              </button>
            )}

            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarFileChange}
              className="hidden"
            />
          </div>
        </div>

        {/* Hộp thoại căn chỉnh vùng cắt hình tròn cho ảnh đại diện */}
        <AvatarCropModal
          isOpen={Boolean(cropSourceFile)}
          file={cropSourceFile}
          onCancel={() => setCropSourceFile(null)}
          onConfirm={handleConfirmCrop}
        />

        {/* 2. BÊN DƯỚI: CÁC TRƯỜNG THÔNG TIN */}
        <div className="space-y-3 mt-0.5">
          {/* Trường 1: Họ và tên */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              Họ và tên <span className="text-crimson-primary">*</span>
            </label>
            {!isEditing ? (
              <div className="h-10 px-3.5 rounded-xl border border-slate-200/90 bg-slate-50/60 hover:bg-slate-50 transition-colors flex items-center gap-2.5 text-slate-800 text-xs font-semibold">
                <span className="material-symbols-outlined text-[19px] text-slate-400 shrink-0">
                  badge
                </span>
                <span className="truncate">{userData.fullName}</span>
              </div>
            ) : (
              <div className="relative">
                <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-[19px] pointer-events-none">
                  badge
                </span>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="Ví dụ: Nguyễn Văn A"
                  className="w-full h-10 pl-10 pr-3.5 rounded-xl border border-slate-200 bg-white focus:border-crimson-primary focus:ring-2 focus:ring-crimson-primary/20 outline-none text-slate-900 text-xs font-semibold transition-all"
                  required
                />
              </div>
            )}
          </div>

          {/* Trường 2: Email (Luôn read-only) */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              Email <span className="text-crimson-primary">*</span>
            </label>
            <div
              className={`h-10 px-3.5 rounded-xl border border-slate-200/90 flex items-center justify-between gap-2 text-xs transition-colors ${
                isEditing
                  ? 'bg-slate-100/70 text-slate-500 cursor-not-allowed'
                  : 'bg-slate-50/60 hover:bg-slate-50 text-slate-800'
              }`}
              title={isEditing ? 'Email không thể thay đổi' : undefined}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="material-symbols-outlined text-[19px] text-slate-400 shrink-0">
                  mail
                </span>
                <span
                  className={`truncate font-semibold ${
                    isEditing ? 'text-slate-500' : 'text-slate-800'
                  }`}
                >
                  {userData.email}
                </span>
              </div>
              {!isEditing ? (
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-crimson-primary hover:bg-slate-200/60 transition-colors cursor-pointer"
                  title="Sao chép email"
                >
                  <span className="material-symbols-outlined text-[15px]">
                    {copySuccess ? 'check' : 'content_copy'}
                  </span>
                </button>
              ) : (
                <span
                  className="material-symbols-outlined text-[15px] text-slate-400 shrink-0"
                  title="Không thể chỉnh sửa email"
                >
                  lock
                </span>
              )}
            </div>
          </div>

          {/* Trường 3 & 4: Ngày sinh & Giới tính (Grid 2 cột) */}
          <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-2.5">
            {/* Cột Ngày sinh */}
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Ngày sinh <span className="text-crimson-primary">*</span>
              </label>
              {!isEditing ? (
                <div
                  onClick={handleStartEdit}
                  className="h-10 px-3 rounded-xl border border-slate-200/90 bg-slate-50/60 hover:bg-slate-50 transition-colors flex items-center justify-between gap-1 text-slate-800 text-xs font-semibold cursor-pointer"
                  title="Bấm để đổi ngày sinh"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="material-symbols-outlined text-[18px] text-slate-400 shrink-0">
                      calendar_month
                    </span>
                    <span className="truncate text-xs">{formatDate(userData.dateOfBirth)}</span>
                  </div>
                  <span className="material-symbols-outlined text-[16px] text-slate-400 shrink-0">
                    expand_more
                  </span>
                </div>
              ) : (
                <DatePicker
                  value={dateOfBirth}
                  onChange={(newDate) => {
                    setDateOfBirth(newDate);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="dd/mm/yyyy"
                  className="!h-10 !text-xs !pl-9 !pr-12"
                  required
                />
              )}
            </div>

            {/* Cột Giới tính (Segmented control: Nam / Nữ / Khác) */}
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">
                Giới tính <span className="text-crimson-primary">*</span>
              </label>
              <div className="h-10 p-1 bg-slate-100/90 rounded-xl border border-slate-200/90 grid grid-cols-3 gap-1">
                {[
                  { id: 'MALE', label: 'Nam' },
                  { id: 'FEMALE', label: 'Nữ' },
                  { id: 'OTHER', label: 'Khác' },
                ].map((item) => {
                  const isSelected = normalizedGender === item.id;
                  if (!isEditing) {
                    return (
                      <div
                        key={item.id}
                        className={`h-full rounded-lg flex items-center justify-center text-xs transition-all select-none ${
                          isSelected
                            ? 'bg-crimson-primary text-white font-bold shadow-xs'
                            : 'text-slate-500 font-medium'
                        }`}
                      >
                        {item.label}
                      </div>
                    );
                  }
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setGender(item.id)}
                      className={`h-full rounded-lg flex items-center justify-center text-xs transition-all cursor-pointer select-none ${
                        isSelected
                          ? 'bg-crimson-primary text-white font-bold shadow-xs'
                          : 'text-slate-500 hover:text-slate-800 hover:bg-white/60 font-medium'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Trường 5: Tỉnh / Thành phố */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
              <span>Tỉnh / Thành phố</span>
              {isEditing && loadingProvinces && (
                <span className="text-[11px] text-slate-400 font-normal italic">Đang tải...</span>
              )}
            </label>
            {!isEditing ? (
              <div
                onClick={handleStartEdit}
                className="h-10 px-3.5 rounded-xl border border-slate-200/90 bg-slate-50/60 hover:bg-slate-50 transition-colors flex items-center gap-2.5 text-slate-800 text-xs font-semibold cursor-pointer"
                title="Bấm để chỉnh sửa Tỉnh / Thành phố"
              >
                <span className="material-symbols-outlined text-[19px] text-slate-400 shrink-0">
                  location_city
                </span>
                <span
                  className={`truncate ${
                    !userData.provinceName ? 'text-slate-400 font-normal italic' : 'text-slate-800'
                  }`}
                >
                  {userData.provinceName || 'Chưa cập nhật'}
                </span>
              </div>
            ) : (
              <SearchableSelect
                value={selectedProvinceCode}
                onChange={handleProvinceSelect}
                options={provinces}
                placeholder="Gõ hoặc chọn Tỉnh / Thành phố..."
                icon="location_city"
                loading={loadingProvinces}
                className="w-full"
                inputClassName="!h-10 !text-xs !font-semibold"
              />
            )}
          </div>

          {/* Trường 6: Phường / Xã */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
              <span>Phường / Xã</span>
              {isEditing && loadingWards && (
                <span className="text-[11px] text-slate-400 font-normal italic">Đang tải...</span>
              )}
            </label>
            {!isEditing ? (
              <div
                onClick={handleStartEdit}
                className="h-10 px-3.5 rounded-xl border border-slate-200/90 bg-slate-50/60 hover:bg-slate-50 transition-colors flex items-center gap-2.5 text-slate-800 text-xs font-semibold cursor-pointer"
                title="Bấm để chỉnh sửa Phường / Xã"
              >
                <span className="material-symbols-outlined text-[19px] text-slate-400 shrink-0">
                  home_pin
                </span>
                <span
                  className={`truncate ${
                    !userData.wardName ? 'text-slate-400 font-normal italic' : 'text-slate-800'
                  }`}
                >
                  {userData.wardName || 'Chưa cập nhật'}
                </span>
              </div>
            ) : (
              <SearchableSelect
                value={selectedWardCode}
                onChange={handleWardSelect}
                options={wards}
                placeholder={
                  selectedProvinceCode
                    ? 'Gõ hoặc chọn Phường / Xã...'
                    : 'Vui lòng chọn Tỉnh / Thành phố trước'
                }
                icon="home_pin"
                disabled={!selectedProvinceCode || loadingWards}
                loading={loadingWards}
                className="w-full"
                inputClassName="!h-10 !text-xs !font-semibold"
              />
            )}
          </div>

          {/* Trường 7: Ngày tạo tài khoản (Luôn read-only) */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">
              Ngày tạo tài khoản
            </label>
            <div
              className={`h-10 px-3.5 rounded-xl border border-slate-200/90 flex items-center gap-2.5 text-xs font-semibold transition-colors ${
                isEditing
                  ? 'bg-slate-100/70 text-slate-500 cursor-not-allowed'
                  : 'bg-slate-50/60 hover:bg-slate-50 text-slate-800'
              }`}
            >
              <span className="material-symbols-outlined text-[19px] text-slate-400 shrink-0">
                event_available
              </span>
              <span className="truncate">{formatDate(userData.createdAt)}</span>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
