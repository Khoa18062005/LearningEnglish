import React, { useEffect, useState, useRef, useImperativeHandle } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle, Color, FontSize } from '@tiptap/extension-text-style';
import { TableKit } from '@tiptap/extension-table';
import { trimSelectionRange } from '../features/reading-lists/components/ReadingPassageReader';

// Danh sách các màu chữ thông dụng (đã bỏ màu đỏ để tránh trùng với từ vựng tự động tô đỏ)
const TEXT_COLORS = [
  { label: 'Mặc định (Đen)', value: '#0f172a' },
  { label: 'Xanh dương', value: '#2563eb' },
  { label: 'Xanh lá', value: '#16a34a' },
  { label: 'Cam đậm', value: '#ea580c' },
  { label: 'Tím', value: '#9333ea' },
  { label: 'Hổ phách', value: '#d97706' },
  { label: 'Xám', value: '#64748b' },
];

// Danh sách màu Highlight đa dạng cho học tập
const HIGHLIGHT_COLORS = [
  { label: 'Vàng pastel (Từ mới)', value: '#fef08a', textClass: 'text-amber-800' },
  { label: 'Xanh lá pastel (Bằng chứng)', value: '#bbf7d0', textClass: 'text-emerald-800' },
  { label: 'Xanh lam pastel (Ngữ pháp)', value: '#bae6fd', textClass: 'text-sky-800' },
  { label: 'Cam pastel (Lưu ý)', value: '#fed7aa', textClass: 'text-orange-800' },
  { label: 'Hồng pastel (Cạm bẫy)', value: '#fecdd3', textClass: 'text-rose-800' },
  { label: 'Tím pastel (Collocation)', value: '#e9d5ff', textClass: 'text-purple-800' },
];

const FONT_SIZE_OPTIONS = ['12px', '13px', '14px', '15px', '16px', '18px', '20px', '24px', '28px'];

export default function TipTapEditor({
  content = '',
  onChange,
  onSaveShortcut,
  placeholder = 'Nhập hoặc dán nội dung bài đọc, transcript nghe tại đây...',
  editable = true,
  minHeight = '180px',
  className = '',
  editorRef,
}) {
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showHighlightPicker, setShowHighlightPicker] = useState(false);
  const [showFontSizePicker, setShowFontSizePicker] = useState(false);
  const [showTableMenu, setShowTableMenu] = useState(false);
  const [tableGridHover, setTableGridHover] = useState({ rows: 0, cols: 0 });
  const colorPickerRef = useRef(null);
  const highlightPickerRef = useRef(null);
  const fontSizePickerRef = useRef(null);
  const tableMenuRef = useRef(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [2, 3],
        },
      }),
      Placeholder.configure({
        placeholder,
      }),
      Highlight.configure({
        multicolor: true,
      }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
        alignments: ['left', 'center', 'right', 'justify'],
      }),
      TextStyle,
      Color,
      FontSize,
      TableKit.configure({
        table: {
          resizable: true,
        },
      }),
    ],
    content: content || '',
    editable,
    editorProps: {
      handleKeyDown: (view, event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
          if (onSaveShortcut) {
            event.preventDefault();
            onSaveShortcut();
            return true;
          }
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      const text = ed.getText();
      const words = text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0;
      if (onChange) {
        onChange(html, words);
      }
    },
  });

  // Expose editor instance qua editorRef nếu được truyền (dùng useImperativeHandle để không mutate props trực tiếp)
  useImperativeHandle(editorRef, () => editor, [editor]);

  // Tự động đóng dropdown khi click ra ngoài
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (colorPickerRef.current && !colorPickerRef.current.contains(e.target)) {
        setShowColorPicker(false);
      }
      if (highlightPickerRef.current && !highlightPickerRef.current.contains(e.target)) {
        setShowHighlightPicker(false);
      }
      if (fontSizePickerRef.current && !fontSizePickerRef.current.contains(e.target)) {
        setShowFontSizePicker(false);
      }
      if (tableMenuRef.current && !tableMenuRef.current.contains(e.target)) {
        setShowTableMenu(false);
        setTableGridHover({ rows: 0, cols: 0 });
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Đồng bộ nội dung khi prop content thay đổi từ bên ngoài
  useEffect(() => {
    if (editor && content !== undefined) {
      const currentHtml = editor.getHTML();
      if (content !== currentHtml && (content || currentHtml !== '<p></p>')) {
        editor.commands.setContent(content || '', false);
      }
    }
  }, [content, editor]);

  if (!editor) {
    return (
      <div
        className="w-full bg-white rounded-xl border border-slate-200 p-4 animate-pulse text-xs text-slate-400"
        style={{ minHeight }}
      >
        Đang khởi tạo trình soạn thảo bài đọc...
      </div>
    );
  }

  const wordCount = editor.getText().trim()
    ? editor.getText().trim().split(/\s+/).filter(Boolean).length
    : 0;

  const currentColor = editor.getAttributes('textStyle').color || '#0f172a';
  const currentFontSize = editor.getAttributes('textStyle').fontSize || '';

  return (
    <div
      className={`w-full bg-white rounded-xl border border-slate-200 shadow-2xs overflow-visible transition-colors focus-within:border-slate-300 ${className}`}
    >
      {/* Toolbar */}
      {editable && (
        <div className="px-2.5 py-1.5 bg-slate-50/95 border-b border-slate-200/80 rounded-t-xl flex flex-wrap items-center gap-1 text-slate-600 select-none relative z-20">
          {/* Bold */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBold().run()}
            disabled={!editor.can().chain().focus().toggleBold().run()}
            title="In đậm (Ctrl+B)"
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors text-xs cursor-pointer ${
              editor.isActive('bold')
                ? 'bg-crimson-primary text-white font-bold shadow-2xs'
                : 'hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">format_bold</span>
          </button>

          {/* Italic */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            disabled={!editor.can().chain().focus().toggleItalic().run()}
            title="In nghiêng (Ctrl+I)"
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors text-xs cursor-pointer ${
              editor.isActive('italic')
                ? 'bg-crimson-primary text-white font-bold shadow-2xs'
                : 'hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">format_italic</span>
          </button>

          {/* Strike */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleStrike().run()}
            disabled={!editor.can().chain().focus().toggleStrike().run()}
            title="Gạch ngang"
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors text-xs cursor-pointer ${
              editor.isActive('strike')
                ? 'bg-crimson-primary text-white font-bold shadow-2xs'
                : 'hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">strikethrough_s</span>
          </button>

          {/* Đổi màu chữ (Text Color) */}
          <div className="relative" ref={colorPickerRef}>
            <button
              type="button"
              onClick={() => {
                setShowColorPicker(!showColorPicker);
                setShowHighlightPicker(false);
                setShowFontSizePicker(false);
                setShowTableMenu(false);
              }}
              title="Đổi màu chữ"
              className={`w-7 h-7 rounded-lg flex flex-col items-center justify-center transition-colors cursor-pointer ${
                showColorPicker
                  ? 'bg-slate-200 text-slate-900'
                  : 'hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              <span className="material-symbols-outlined text-[16px] leading-none">format_color_text</span>
              <span
                className="w-3.5 h-1 rounded-full mt-0.5"
                style={{ backgroundColor: currentColor }}
              />
            </button>

            {/* Dropdown bảng chọn màu chữ (chỉ các khối vuông màu nhỏ gọn) */}
            {showColorPicker && (
              <div className="absolute left-0 top-full mt-1.5 p-1.5 bg-white rounded-xl shadow-xl border border-slate-200 z-50 flex items-center gap-1 animate-in fade-in zoom-in-95 duration-150">
                {TEXT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => {
                      editor.chain().focus().setColor(c.value).run();
                      setShowColorPicker(false);
                    }}
                    title={c.label}
                    className="w-6 h-6 rounded-md border border-slate-200 hover:scale-110 transition-transform cursor-pointer shadow-2xs flex items-center justify-center shrink-0"
                    style={{ backgroundColor: c.value }}
                  >
                    {currentColor.toLowerCase() === c.value.toLowerCase() && (
                      <span className="material-symbols-outlined text-white text-[12px] font-bold">check</span>
                    )}
                  </button>
                ))}

                <span className="w-px h-4 bg-slate-200 mx-0.5" />

                {/* Nút reset màu chữ về mặc định */}
                <button
                  type="button"
                  onClick={() => {
                    editor.chain().focus().unsetColor().run();
                    setShowColorPicker(false);
                  }}
                  title="Màu mặc định"
                  className="w-6 h-6 rounded-md border border-dashed border-slate-300 hover:border-slate-500 hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[15px]">format_color_reset</span>
                </button>
              </div>
            )}
          </div>

          <span className="w-px h-4 bg-slate-200 mx-1" />

          {/* Chọn cỡ chữ (Font Size) thay cho H2/H3 */}
          <div className="relative" ref={fontSizePickerRef}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setShowFontSizePicker((prev) => !prev);
                setShowColorPicker(false);
                setShowHighlightPicker(false);
                setShowTableMenu(false);
              }}
              title="Cỡ chữ (Font Size)"
              className={`h-7 px-2 rounded-lg inline-flex items-center gap-1 transition-colors text-[11.5px] font-bold cursor-pointer ${
                showFontSizePicker || currentFontSize
                  ? 'bg-crimson-primary/10 text-crimson-primary'
                  : 'hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">format_size</span>
              <span className="tabular-nums min-w-[26px] text-center">
                {currentFontSize ? currentFontSize.replace('px', '') : '14'}
              </span>
              <span className="material-symbols-outlined text-[14px] -ml-0.5 opacity-70">expand_more</span>
            </button>

            {showFontSizePicker && (
              <div className="absolute left-0 top-full mt-1.5 w-32 p-1.5 bg-white rounded-xl shadow-lg border border-slate-200 z-50 flex flex-col gap-0.5 animate-in fade-in zoom-in-95 duration-150">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    editor.chain().focus().unsetFontSize().run();
                    setShowFontSizePicker(false);
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                    !currentFontSize
                      ? 'bg-crimson-primary/10 text-crimson-primary'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span>Mặc định</span>
                  {!currentFontSize && <span className="material-symbols-outlined text-[14px]">check</span>}
                </button>
                <div className="h-px bg-slate-100 my-0.5" />
                {FONT_SIZE_OPTIONS.map((sz) => {
                  const active = currentFontSize === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        editor.chain().focus().setFontSize(sz).run();
                        setShowFontSizePicker(false);
                      }}
                      className={`w-full px-2.5 py-1 rounded-lg text-left text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                        active
                          ? 'bg-crimson-primary text-white'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                      }`}
                    >
                      <span className="tabular-nums">{sz}</span>
                      {active && <span className="material-symbols-outlined text-[14px]">check</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <span className="w-px h-4 bg-slate-200 mx-1" />

          {/* Căn lề: Căn trái */}
          <button
            type="button"
            onClick={() => editor.chain().focus().setTextAlign('left').run()}
            title="Căn lề trái"
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors text-xs cursor-pointer ${
              editor.isActive({ textAlign: 'left' })
                ? 'bg-crimson-primary text-white font-bold shadow-2xs'
                : 'hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">format_align_left</span>
          </button>

          {/* Căn lề: Căn giữa */}
          <button
            type="button"
            onClick={() => editor.chain().focus().setTextAlign('center').run()}
            title="Căn giữa"
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors text-xs cursor-pointer ${
              editor.isActive({ textAlign: 'center' })
                ? 'bg-crimson-primary text-white font-bold shadow-2xs'
                : 'hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">format_align_center</span>
          </button>

          {/* Căn lề: Căn phải */}
          <button
            type="button"
            onClick={() => editor.chain().focus().setTextAlign('right').run()}
            title="Căn lề phải"
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors text-xs cursor-pointer ${
              editor.isActive({ textAlign: 'right' })
                ? 'bg-crimson-primary text-white font-bold shadow-2xs'
                : 'hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">format_align_right</span>
          </button>

          {/* Căn lề: Căn đều 2 bên (Justify) */}
          <button
            type="button"
            onClick={() => editor.chain().focus().setTextAlign('justify').run()}
            title="Căn đều 2 bên (Justify)"
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors text-xs cursor-pointer ${
              editor.isActive({ textAlign: 'justify' })
                ? 'bg-crimson-primary text-white font-bold shadow-2xs'
                : 'hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">format_align_justify</span>
          </button>

          <span className="w-px h-4 bg-slate-200 mx-1" />

          {/* Bullet List */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            title="Danh sách gạch đầu dòng"
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors text-xs cursor-pointer ${
              editor.isActive('bulletList')
                ? 'bg-crimson-primary text-white font-bold shadow-2xs'
                : 'hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">format_list_bulleted</span>
          </button>

          {/* Ordered List */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            title="Danh sách số thứ tự"
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors text-xs cursor-pointer ${
              editor.isActive('orderedList')
                ? 'bg-crimson-primary text-white font-bold shadow-2xs'
                : 'hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">format_list_numbered</span>
          </button>

          {/* Blockquote */}
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            title="Trích dẫn đoạn văn (Quote)"
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors text-xs cursor-pointer ${
              editor.isActive('blockquote')
                ? 'bg-crimson-primary text-white font-bold shadow-2xs'
                : 'hover:bg-slate-200/70 hover:text-slate-900'
            }`}
          >
            <span className="material-symbols-outlined text-[17px]">format_quote</span>
          </button>

          {/* Divider */}
          <button
            type="button"
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
            title="Thước kẻ ngăn cách đoạn"
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-slate-200/70 hover:text-slate-900 transition-colors text-xs cursor-pointer"
          >
            <span className="material-symbols-outlined text-[17px]">horizontal_rule</span>
          </button>

          {/* Table (Chèn & chỉnh sửa bảng) */}
          <div className="relative" ref={tableMenuRef}>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setShowTableMenu((prev) => !prev);
                setTableGridHover({ rows: 0, cols: 0 });
                setShowColorPicker(false);
                setShowHighlightPicker(false);
                setShowFontSizePicker(false);
              }}
              title={editor.isActive('table') ? 'Chỉnh sửa bảng' : 'Chèn bảng'}
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors text-xs cursor-pointer ${
                editor.isActive('table') || showTableMenu
                  ? 'bg-crimson-primary text-white font-bold shadow-2xs'
                  : 'hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]">table_chart</span>
            </button>

            {showTableMenu && (
              <div className="absolute left-0 top-full mt-1.5 bg-white rounded-xl shadow-xl border border-slate-200 z-50 animate-in fade-in zoom-in-95 duration-150">
                {!editor.isActive('table') ? (
                  <div className="p-2.5 w-[178px]">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold text-slate-700">Chèn bảng</span>
                      <span className="text-[11px] font-semibold text-crimson-primary tabular-nums">
                        {tableGridHover.rows > 0
                          ? `${tableGridHover.rows} × ${tableGridHover.cols}`
                          : 'Chọn kích thước'}
                      </span>
                    </div>
                    <div
                      className="grid grid-cols-6 gap-1"
                      onMouseLeave={() => setTableGridHover({ rows: 0, cols: 0 })}
                    >
                      {Array.from({ length: 36 }).map((_, idx) => {
                        const r = Math.floor(idx / 6) + 1;
                        const c = (idx % 6) + 1;
                        const active = r <= tableGridHover.rows && c <= tableGridHover.cols;
                        return (
                          <button
                            key={`${r}-${c}`}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onMouseEnter={() => setTableGridHover({ rows: r, cols: c })}
                            onClick={() => {
                              editor
                                .chain()
                                .focus()
                                .insertTable({ rows: r, cols: c, withHeaderRow: true })
                                .run();
                              setShowTableMenu(false);
                              setTableGridHover({ rows: 0, cols: 0 });
                            }}
                            title={`Bảng ${r} hàng × ${c} cột`}
                            className={`w-5 h-5 rounded-[4px] border transition-colors cursor-pointer ${
                              active
                                ? 'bg-crimson-primary/15 border-crimson-primary'
                                : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="p-1.5 w-48 flex flex-col gap-0.5 text-xs">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        editor.chain().focus().addRowBefore().run();
                        setShowTableMenu(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px] text-slate-500">add_row_above</span>
                      <span>Thêm hàng trên</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        editor.chain().focus().addRowAfter().run();
                        setShowTableMenu(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px] text-slate-500">add_row_below</span>
                      <span>Thêm hàng dưới</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        editor.chain().focus().deleteRow().run();
                        setShowTableMenu(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px] text-slate-500">table_rows</span>
                      <span>Xóa hàng hiện tại</span>
                    </button>

                    <div className="h-px bg-slate-100 my-0.5" />

                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        editor.chain().focus().addColumnBefore().run();
                        setShowTableMenu(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px] text-slate-500">add_column_left</span>
                      <span>Thêm cột bên trái</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        editor.chain().focus().addColumnAfter().run();
                        setShowTableMenu(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px] text-slate-500">add_column_right</span>
                      <span>Thêm cột bên phải</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        editor.chain().focus().deleteColumn().run();
                        setShowTableMenu(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px] text-slate-500">view_column</span>
                      <span>Xóa cột hiện tại</span>
                    </button>

                    <div className="h-px bg-slate-100 my-0.5" />

                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      disabled={!editor.can().mergeCells()}
                      onClick={() => {
                        editor.chain().focus().mergeCells().run();
                        setShowTableMenu(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px] text-slate-500">cell_merge</span>
                      <span>Gộp các ô đã chọn</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      disabled={!editor.can().splitCell()}
                      onClick={() => {
                        editor.chain().focus().splitCell().run();
                        setShowTableMenu(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px] text-slate-500">splitscreen_right</span>
                      <span>Tách ô</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        editor.chain().focus().toggleHeaderRow().run();
                        setShowTableMenu(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px] text-slate-500">title</span>
                      <span>Bật/tắt hàng tiêu đề</span>
                    </button>

                    <div className="h-px bg-slate-100 my-0.5" />

                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        editor.chain().focus().deleteTable().run();
                        setShowTableMenu(false);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]">delete</span>
                      <span>Xóa bảng</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <span className="w-px h-4 bg-slate-200 mx-1" />

          {/* Chọn màu Highlight (Đưa xuống cuối thanh công cụ) */}
          <div className="relative" ref={highlightPickerRef}>
            <button
              type="button"
              onClick={() => {
                setShowHighlightPicker(!showHighlightPicker);
                setShowColorPicker(false);
                setShowFontSizePicker(false);
                setShowTableMenu(false);
              }}
              title="Tô sáng / Highlight nhiều màu"
              className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors text-xs cursor-pointer ${
                editor.isActive('highlight') || showHighlightPicker
                  ? 'bg-slate-200 text-slate-900 font-bold shadow-2xs'
                  : 'hover:bg-slate-200/70 hover:text-slate-900'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]">ink_highlighter</span>
            </button>

            {/* Dropdown bảng màu Highlight (chỉ các khối vuông màu nhỏ gọn) */}
            {showHighlightPicker && (
              <div className="absolute left-0 sm:right-0 sm:left-auto top-full mt-1.5 p-1.5 bg-white rounded-xl shadow-xl border border-slate-200 z-50 flex items-center gap-1 animate-in fade-in zoom-in-95 duration-150">
                {HIGHLIGHT_COLORS.map((h) => (
                  <button
                    key={h.value}
                    type="button"
                    onClick={() => {
                      const { from, to, empty } = editor.state.selection;
                      if (!empty && from !== to) {
                        const trimmed = trimSelectionRange(editor.state.doc, from, to);
                        if (trimmed.isValid) {
                          editor.chain().focus().setTextSelection({ from: trimmed.from, to: trimmed.to }).setHighlight({ color: h.value }).run();
                        }
                      } else {
                        editor.chain().focus().setHighlight({ color: h.value }).run();
                      }
                      setShowHighlightPicker(false);
                    }}
                    title={h.label}
                    className="w-6 h-6 rounded-md border border-black/10 hover:scale-110 transition-transform cursor-pointer shadow-2xs shrink-0"
                    style={{ backgroundColor: h.value }}
                  />
                ))}

                <span className="w-px h-4 bg-slate-200 mx-0.5" />

                {/* Nút Xóa Highlight */}
                <button
                  type="button"
                  onClick={() => {
                    editor.chain().focus().unsetHighlight().run();
                    setShowHighlightPicker(false);
                  }}
                  title="Xóa Highlight"
                  className="w-6 h-6 rounded-md border border-dashed border-slate-300 hover:border-rose-400 hover:bg-rose-50 text-slate-400 hover:text-rose-600 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[15px]">format_color_reset</span>
                </button>
              </div>
            )}
          </div>

          <div className="ml-auto flex items-center gap-1">
            {/* Undo */}
            <button
              type="button"
              onClick={() => editor.chain().focus().undo().run()}
              disabled={!editor.can().chain().focus().undo().run()}
              title="Hoàn tác (Ctrl+Z)"
              className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-xs cursor-pointer"
            >
              <span className="material-symbols-outlined text-[17px]">undo</span>
            </button>

            {/* Redo */}
            <button
              type="button"
              onClick={() => editor.chain().focus().redo().run()}
              disabled={!editor.can().chain().focus().redo().run()}
              title="Làm lại (Ctrl+Y)"
              className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-xs cursor-pointer"
            >
              <span className="material-symbols-outlined text-[17px]">redo</span>
            </button>

            {/* Word count badge */}
            <span className="ml-1 px-2 py-0.5 rounded-md bg-slate-200/70 text-[10.5px] font-semibold text-slate-600">
              {wordCount} từ
            </span>
          </div>
        </div>
      )}

      {/* Thanh thao tác nhanh cho Bảng (tự động hiện khi con trỏ đang nằm trong bảng) */}
      {editable && editor.isActive('table') && (
        <div className="px-2.5 py-1 bg-slate-100/80 border-b border-slate-200/80 flex flex-wrap items-center gap-1 text-[11px] text-slate-700 select-none">
          <span className="inline-flex items-center gap-1 pr-1.5 mr-0.5 text-[10.5px] font-bold text-crimson-primary border-r border-slate-200">
            <span className="material-symbols-outlined text-[14px]">table_chart</span>
            <span>Bảng</span>
          </span>

          {/* Hàng */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().addRowBefore().run()}
            title="Thêm hàng phía trên"
            className="h-6 px-1.5 rounded-md inline-flex items-center gap-1 font-medium hover:bg-white hover:text-slate-900 hover:shadow-2xs transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px] text-slate-500">add_row_above</span>
            <span>+ Hàng trên</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().addRowAfter().run()}
            title="Thêm hàng phía dưới"
            className="h-6 px-1.5 rounded-md inline-flex items-center gap-1 font-medium hover:bg-white hover:text-slate-900 hover:shadow-2xs transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px] text-slate-500">add_row_below</span>
            <span>+ Hàng dưới</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().deleteRow().run()}
            title="Xóa hàng hiện tại"
            className="h-6 px-1.5 rounded-md inline-flex items-center gap-0.5 font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">remove</span>
            <span>Hàng</span>
          </button>

          <span className="w-px h-3.5 bg-slate-200 mx-0.5" />

          {/* Cột */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().addColumnBefore().run()}
            title="Thêm cột bên trái"
            className="h-6 px-1.5 rounded-md inline-flex items-center gap-1 font-medium hover:bg-white hover:text-slate-900 hover:shadow-2xs transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px] text-slate-500">add_column_left</span>
            <span>+ Cột trái</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().addColumnAfter().run()}
            title="Thêm cột bên phải"
            className="h-6 px-1.5 rounded-md inline-flex items-center gap-1 font-medium hover:bg-white hover:text-slate-900 hover:shadow-2xs transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px] text-slate-500">add_column_right</span>
            <span>+ Cột phải</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().deleteColumn().run()}
            title="Xóa cột hiện tại"
            className="h-6 px-1.5 rounded-md inline-flex items-center gap-0.5 font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">remove</span>
            <span>Cột</span>
          </button>

          <span className="w-px h-3.5 bg-slate-200 mx-0.5" />

          {/* Gộp / Tách / Tiêu đề */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            disabled={!editor.can().mergeCells()}
            onClick={() => editor.chain().focus().mergeCells().run()}
            title="Gộp các ô đang chọn"
            className="h-6 px-1.5 rounded-md inline-flex items-center gap-1 font-medium hover:bg-white hover:text-slate-900 hover:shadow-2xs disabled:opacity-35 disabled:cursor-not-allowed transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px] text-slate-500">cell_merge</span>
            <span>Gộp ô</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            disabled={!editor.can().splitCell()}
            onClick={() => editor.chain().focus().splitCell().run()}
            title="Tách ô đã gộp"
            className="h-6 px-1.5 rounded-md inline-flex items-center gap-1 font-medium hover:bg-white hover:text-slate-900 hover:shadow-2xs disabled:opacity-35 disabled:cursor-not-allowed transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px] text-slate-500">splitscreen_right</span>
            <span>Tách ô</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleHeaderRow().run()}
            title="Bật/tắt hàng tiêu đề"
            className="h-6 px-1.5 rounded-md inline-flex items-center gap-1 font-medium hover:bg-white hover:text-slate-900 hover:shadow-2xs transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px] text-slate-500">title</span>
            <span>Tiêu đề</span>
          </button>

          {/* Xóa bảng */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().deleteTable().run()}
            title="Xóa toàn bộ bảng"
            className="ml-auto h-6 px-2 rounded-md inline-flex items-center gap-1 font-semibold text-rose-600 hover:bg-rose-100/80 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[14px]">delete</span>
            <span>Xóa bảng</span>
          </button>
        </div>
      )}

      {/* Editor Content Area */}
      <div
        onMouseDown={(e) => {
          if (!editable || !editor) return;
          const proseEl = e.currentTarget.querySelector('.ProseMirror');
          if (proseEl && !proseEl.contains(e.target)) {
            e.preventDefault();
            editor.chain().focus('end').run();
          }
        }}
        className={`p-3.5 bg-white text-xs text-text-high-contrast leading-relaxed overflow-y-auto custom-scrollbar flex flex-col ${
          editable ? 'rounded-b-xl cursor-text' : 'rounded-xl'
        }`}
      >
        <EditorContent
          editor={editor}
          className="tiptap-content flex-1 flex flex-col outline-none focus:outline-none [&_.ProseMirror]:flex-1"
          style={{ minHeight }}
        />
      </div>
    </div>
  );
}
