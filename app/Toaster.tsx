"use client";

import { useEffect, useState } from "react";

// Shows a short message at the bottom of the screen. Any part of the site can
// raise one with:  toast("Highlight saved")
export function toast(message: string) {
  window.dispatchEvent(new CustomEvent("staxlib:toast", { detail: message }));
}

export default function Toaster() {
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = (e: Event) => {
      setMessage(String((e as CustomEvent).detail));
      clearTimeout(timer);
      timer = setTimeout(() => setMessage(null), 2600);
    };
    window.addEventListener("staxlib:toast", show);
    return () => {
      window.removeEventListener("staxlib:toast", show);
      clearTimeout(timer);
    };
  }, []);

  return (
    <div className="ui-toast-area" role="status" aria-live="polite">
      {message && <div className="ui-toast">{message}</div>}
    </div>
  );
}
