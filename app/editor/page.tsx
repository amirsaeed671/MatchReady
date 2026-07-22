"use client";

// Editor route. The editor is 100% client-side (Konva) so it is loaded with
// ssr:false. useSearchParams requires a Suspense boundary or the build fails
// (implementation plan §1 gotcha 3).

import dynamic from "next/dynamic";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

const Editor = dynamic(() => import("@/components/Editor").then((m) => m.Editor), {
  ssr: false,
  loading: () => <div className="route-loading">Loading editor…</div>,
});

function EditorWithParams() {
  const params = useSearchParams();
  return (
    <Editor
      initialId={params.get("id") ?? undefined}
      initialTemplate={params.get("template") ?? undefined}
    />
  );
}

export default function EditorPage() {
  return (
    <Suspense fallback={<div className="route-loading">Loading…</div>}>
      <EditorWithParams />
    </Suspense>
  );
}
