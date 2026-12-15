import { useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Heading2,
  Heading3,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Quote,
  Link2,
  ImagePlus,
  Minus,
  Undo2,
  Redo2,
  Loader2,
} from "lucide-react";

interface Props {
  initialHtml: string;
  onChange: (html: string) => void;
}

export default function RichTextEditor({ initialHtml, onChange }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: {
          openOnClick: false,
          HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" },
        },
      }),
      Image.configure({
        allowBase64: false,
      }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Placeholder.configure({
        placeholder: "Escribe o pega aquí el contenido completo del artículo...",
      }),
    ],
    content: initialHtml,
    immediatelyRender: false,
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
    },
  });

  async function handleInlineImageUpload(file: File) {
    if (!editor) return;
    setUploadError(null);
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body: formData });
      const data = (await res.json()) as { success?: boolean; url?: string; error?: string };
      if (!res.ok || !data.success || !data.url) {
        setUploadError(data.error || "No se pudo subir la imagen.");
        return;
      }
      const alt = window.prompt("Descripción breve de la imagen (opcional):", "") ?? "";
      editor.chain().focus().setImage({ src: data.url, alt }).run();
    } catch {
      setUploadError("Error de red al subir la imagen.");
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleSetLink() {
    if (!editor) return;
    const previousUrl = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("URL del enlace (deja vacío para quitarlo):", previousUrl ?? "https://");
    if (url === null) return;
    const trimmed = url.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    if (!/^https?:\/\/|^mailto:|^\//i.test(trimmed)) {
      window.alert("Ingresa una URL válida que empiece con https://, http:// o /");
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: trimmed }).run();
  }

  const btnBase =
    "p-2 rounded-lg text-gray-700 hover:bg-gray-100 transition-colors cursor-pointer disabled:opacity-40";
  const btnActive = "bg-verde-dark/12 text-verde-dark font-semibold";

  return (
    <div className="rounded-2xl border border-gray-300 bg-white overflow-hidden">
      <div className="flex flex-wrap items-center gap-1 p-2 border-b border-gray-200 bg-gray-50">
        <button
          type="button"
          title="Subtítulo (H2)"
          onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
          className={`${btnBase} ${editor?.isActive("heading", { level: 2 }) ? btnActive : ""}`}
        >
          <Heading2 size={17} />
        </button>
        <button
          type="button"
          title="Subtítulo menor (H3)"
          onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
          className={`${btnBase} ${editor?.isActive("heading", { level: 3 }) ? btnActive : ""}`}
        >
          <Heading3 size={17} />
        </button>

        <span className="w-px h-5 bg-gray-300 mx-1" aria-hidden="true" />

        <button
          type="button"
          title="Negrita"
          onClick={() => editor?.chain().focus().toggleBold().run()}
          className={`${btnBase} ${editor?.isActive("bold") ? btnActive : ""}`}
        >
          <Bold size={17} />
        </button>
        <button
          type="button"
          title="Cursiva"
          onClick={() => editor?.chain().focus().toggleItalic().run()}
          className={`${btnBase} ${editor?.isActive("italic") ? btnActive : ""}`}
        >
          <Italic size={17} />
        </button>
        <button
          type="button"
          title="Subrayado"
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
          className={`${btnBase} ${editor?.isActive("underline") ? btnActive : ""}`}
        >
          <UnderlineIcon size={17} />
        </button>

        <span className="w-px h-5 bg-gray-300 mx-1" aria-hidden="true" />

        <button
          type="button"
          title="Alinear a la izquierda"
          onClick={() => editor?.chain().focus().setTextAlign("left").run()}
          className={`${btnBase} ${editor?.isActive({ textAlign: "left" }) ? btnActive : ""}`}
        >
          <AlignLeft size={17} />
        </button>
        <button
          type="button"
          title="Centrar"
          onClick={() => editor?.chain().focus().setTextAlign("center").run()}
          className={`${btnBase} ${editor?.isActive({ textAlign: "center" }) ? btnActive : ""}`}
        >
          <AlignCenter size={17} />
        </button>
        <button
          type="button"
          title="Alinear a la derecha"
          onClick={() => editor?.chain().focus().setTextAlign("right").run()}
          className={`${btnBase} ${editor?.isActive({ textAlign: "right" }) ? btnActive : ""}`}
        >
          <AlignRight size={17} />
        </button>
        <button
          type="button"
          title="Justificar texto"
          onClick={() => editor?.chain().focus().setTextAlign("justify").run()}
          className={`${btnBase} ${editor?.isActive({ textAlign: "justify" }) ? btnActive : ""}`}
        >
          <AlignJustify size={17} />
        </button>

        <span className="w-px h-5 bg-gray-300 mx-1" aria-hidden="true" />

        <button
          type="button"
          title="Lista con viñetas"
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
          className={`${btnBase} ${editor?.isActive("bulletList") ? btnActive : ""}`}
        >
          <List size={17} />
        </button>
        <button
          type="button"
          title="Lista numerada"
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          className={`${btnBase} ${editor?.isActive("orderedList") ? btnActive : ""}`}
        >
          <ListOrdered size={17} />
        </button>
        <button
          type="button"
          title="Cita"
          onClick={() => editor?.chain().focus().toggleBlockquote().run()}
          className={`${btnBase} ${editor?.isActive("blockquote") ? btnActive : ""}`}
        >
          <Quote size={17} />
        </button>
        <button
          type="button"
          title="Separador"
          onClick={() => editor?.chain().focus().setHorizontalRule().run()}
          className={btnBase}
        >
          <Minus size={17} />
        </button>

        <span className="w-px h-5 bg-gray-300 mx-1" aria-hidden="true" />

        <button
          type="button"
          title="Insertar enlace"
          onClick={handleSetLink}
          className={`${btnBase} ${editor?.isActive("link") ? btnActive : ""}`}
        >
          <Link2 size={17} />
        </button>
        <button
          type="button"
          title="Insertar imagen en el texto"
          disabled={uploadingImage}
          onClick={() => fileInputRef.current?.click()}
          className={btnBase}
        >
          {uploadingImage ? <Loader2 size={17} className="animate-spin" /> : <ImagePlus size={17} />}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleInlineImageUpload(file);
          }}
        />

        <span className="w-px h-5 bg-gray-300 mx-1 ml-auto" aria-hidden="true" />

        <button
          type="button"
          title="Deshacer"
          onClick={() => editor?.chain().focus().undo().run()}
          disabled={!editor?.can().undo()}
          className={btnBase}
        >
          <Undo2 size={17} />
        </button>
        <button
          type="button"
          title="Rehacer"
          onClick={() => editor?.chain().focus().redo().run()}
          disabled={!editor?.can().redo()}
          className={btnBase}
        >
          <Redo2 size={17} />
        </button>
      </div>

      {uploadError && (
        <div className="px-4 py-2 bg-red-50 border-b border-red-200 text-xs text-red-700">
          {uploadError}
        </div>
      )}

      <div className="tiptap-editor article-prose">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
