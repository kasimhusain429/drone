"use client";

import dynamic from "next/dynamic";

// WebGL only exists in the browser; keep three.js out of the server bundle
const Stage = dynamic(() => import("./Stage"), { ssr: false });

export default function StageLoader() {
  return <Stage />;
}
