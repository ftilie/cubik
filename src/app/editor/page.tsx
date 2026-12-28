import type { Metadata } from "next";
import { StickerEditor } from "@/features/editor/sticker-editor";

export const metadata: Metadata = { title: "Editor" };
export default function Page() {
  return (
    <StickerEditor
      title="Editor"
      description="Hold your cube with white on top and green facing you. Pick a colour, then tap stickers to match."
    />
  );
}
