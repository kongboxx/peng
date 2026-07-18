/**
 * Avatar ใช้ซ้ำ — แสดงรูปถ้ามี (image), ไม่มีก็ fallback เป็นตัวย่อชื่อ
 * บนพื้นสีที่ derive จาก id (สีเดิมทุกครั้งสำหรับคน ๆ เดียว).
 * รูปเป็น data URL หรือ URL ธรรมดา จึงใช้ <img> ตรง ๆ (ไม่ผ่าน next/image).
 */
const AVATAR_COLORS = [
  "bg-rose-500",
  "bg-orange-500",
  "bg-amber-500",
  "bg-emerald-600",
  "bg-teal-600",
  "bg-sky-600",
  "bg-indigo-600",
  "bg-violet-600",
  "bg-fuchsia-600",
];

function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase() || "?";
}

const SIZES = {
  sm: "h-6 w-6 text-[10px]",
  md: "h-8 w-8 text-xs",
  lg: "h-20 w-20 text-2xl",
} as const;

export function Avatar({
  id,
  name,
  image,
  size = "sm",
  className = "",
}: {
  id: string;
  name: string;
  image?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const dim = SIZES[size];

  if (image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={image}
        alt={name}
        title={name}
        className={`${dim} avatar-round shrink-0 rounded-full object-cover ${className}`}
      />
    );
  }

  return (
    <span
      title={name}
      className={`${dim} avatar-round flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${
        AVATAR_COLORS[hashCode(id) % AVATAR_COLORS.length]
      } ${className}`}
    >
      {initials(name)}
    </span>
  );
}
