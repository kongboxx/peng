"use client";

import { useCallback, useState, type ReactNode } from "react";
import { useEditor, EditorContent, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";

interface Props {
  /** ชื่อ field ที่จะส่งค่า HTML ไปกับฟอร์ม */
  name: string;
  /** ค่าเริ่มต้น (HTML ที่ sanitize แล้วจาก DB) */
  defaultValue?: string;
  placeholder?: string;
  /** ผูก hidden input กับฟอร์มภายนอกด้วย id (กรณี editor อยู่นอก <form>) */
  form?: string;
}

function Btn({
  onClick,
  active,
  label,
  children,
}: {
  onClick: () => void;
  active?: boolean;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={`flex h-7 min-w-7 items-center justify-center rounded px-1.5 text-sm transition-colors ${
        active
          ? "bg-accent-soft text-accent"
          : "text-muted hover:bg-surface-hover hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span className="mx-0.5 h-5 w-px self-center bg-border" />;
}

function Toolbar({ editor }: { editor: Editor }) {
  const setLink = useCallback(() => {
    const prev = (editor.getAttributes("link").href as string) ?? "";
    const url = window.prompt("URL ของลิงก์ (เว้นว่างเพื่อลบลิงก์)", prev);
    if (url === null) return; // กดยกเลิก
    const chain = editor.chain().focus().extendMarkRange("link");
    if (url === "") chain.unsetLink().run();
    else chain.setLink({ href: url }).run();
  }, [editor]);

  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-border bg-surface px-1.5 py-1">
      <Btn
        label="ตัวหนา"
        active={editor.isActive("bold")}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <span className="font-bold">B</span>
      </Btn>
      <Btn
        label="ตัวเอียง"
        active={editor.isActive("italic")}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <span className="italic">I</span>
      </Btn>
      <Btn
        label="ขีดฆ่า"
        active={editor.isActive("strike")}
        onClick={() => editor.chain().focus().toggleStrike().run()}
      >
        <span className="line-through">S</span>
      </Btn>
      <Btn
        label="โค้ด"
        active={editor.isActive("code")}
        onClick={() => editor.chain().focus().toggleCode().run()}
      >
        <span className="font-mono text-xs">{"</>"}</span>
      </Btn>

      <Divider />

      {([1, 2, 3] as const).map((level) => (
        <Btn
          key={level}
          label={`หัวข้อระดับ ${level}`}
          active={editor.isActive("heading", { level })}
          onClick={() => editor.chain().focus().toggleHeading({ level }).run()}
        >
          <span className="text-xs font-semibold">H{level}</span>
        </Btn>
      ))}

      <Divider />

      <Btn
        label="รายการหัวข้อ"
        active={editor.isActive("bulletList")}
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <span className="text-base leading-none">•≡</span>
      </Btn>
      <Btn
        label="รายการลำดับเลข"
        active={editor.isActive("orderedList")}
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <span className="text-xs font-semibold">1.</span>
      </Btn>
      <Btn
        label="ยกคำพูด"
        active={editor.isActive("blockquote")}
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <span className="text-base leading-none">❝</span>
      </Btn>

      <Divider />

      <Btn label="ลิงก์" active={editor.isActive("link")} onClick={setLink}>
        <span className="text-xs">🔗</span>
      </Btn>
    </div>
  );
}

export function RichTextEditor({
  name,
  defaultValue,
  placeholder,
  form,
}: Props) {
  // ค่าที่จะส่งไปกับฟอร์ม — เริ่มจาก HTML เดิม (sanitize แล้ว), อัปเดตเมื่อพิมพ์
  const [html, setHtml] = useState(defaultValue ?? "");

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: {
          rel: "noopener noreferrer nofollow",
          target: "_blank",
        },
      }),
      Placeholder.configure({ placeholder: placeholder ?? "เพิ่มรายละเอียด…" }),
    ],
    content: defaultValue || "",
    immediatelyRender: false, // กัน hydration mismatch บน Next SSR
    editorProps: {
      attributes: {
        class:
          "rich-text min-h-32 px-3 py-2 text-sm leading-relaxed outline-none",
      },
    },
    onUpdate: ({ editor }) => setHtml(editor.isEmpty ? "" : editor.getHTML()),
  });

  return (
    <div className="overflow-hidden rounded-md border border-border bg-background focus-within:border-accent">
      {editor && <Toolbar editor={editor} />}
      <EditorContent editor={editor} />
      <input type="hidden" name={name} form={form} value={html} readOnly />
    </div>
  );
}
