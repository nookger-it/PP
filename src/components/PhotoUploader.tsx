"use client";

import React, { useRef, useState } from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { compressImageFile } from "@/lib/image";

type Props = {
  value: string;
  onChange: (dataUrl: string) => void;
  label?: string;
};

/**
 * Cross-device photo uploader:
 * - iPhone / Android / iPad: offers direct camera capture OR gallery selection
 * - PC / Desktop: supports drag & drop or standard file picker
 */
export function PhotoUploader({ value, onChange, label = "แนบรูปหลักฐาน (ไม่บังคับ)" }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    setBusy(true);
    try {
      const compressed = await compressImageFile(files[0]);
      onChange(compressed);
    } catch (e) {
      console.error(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="text-xs font-medium text-slate-600">{label}</div>

      {value ? (
        <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="หลักฐาน" className="w-full max-h-56 object-contain bg-slate-900/5" />
          <button
            type="button"
            onClick={() => onChange("")}
            className="absolute top-2 right-2 p-2 rounded-lg bg-rose-600 text-white shadow hover:bg-rose-700 cursor-pointer"
            title="ลบรูปภาพ"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`rounded-xl border-2 border-dashed p-3 transition-colors ${
            dragging
              ? "border-teal-500 bg-teal-50/70"
              : "border-slate-300 bg-slate-50/70"
          }`}
        >
          <div className="flex flex-wrap items-center justify-center gap-2">
            {/* Mobile / Tablet direct camera button */}
            <button
              type="button"
              disabled={busy}
              onClick={() => cameraRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 active:scale-[0.98] cursor-pointer"
            >
              <Camera className="w-4 h-4" />
              {busy ? "กำลังย่อรูป..." : "ถ่ายรูปทันที"}
            </button>

            {/* Gallery / PC File picker */}
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg bg-white text-slate-700 border border-slate-300 text-sm font-medium hover:bg-slate-100 active:scale-[0.98] cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
              เลือกไฟล์ / คลังภาพ
            </button>
          </div>
          <p className="hidden xl:block text-[11px] text-center text-slate-400 mt-2">
            หรือลากไฟล์รูปภาพมาวางในกรอบนี้ได้ทันที
          </p>

          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>
      )}
    </div>
  );
}
