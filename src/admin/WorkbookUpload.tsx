import { Upload } from 'lucide-react';
import { useRef } from 'react';

/** Picks the saved Excel workbook and uploads it (used when the site runs on Vercel). */
export default function WorkbookUploadButton({ upload, busy, className = 'btn btn-ghost btn-sm' }: {
  upload: (file: File) => Promise<void>;
  busy: string | null;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void upload(file);
        }}
      />
      <button
        type="button"
        className={className}
        onClick={() => input.current?.click()}
        disabled={busy !== null}
        title="After saving the workbook in Excel, upload it here so the website and this panel show the changes."
      >
        <Upload size={15} aria-hidden /> {busy ?? 'Upload workbook'}
      </button>
    </>
  );
}
