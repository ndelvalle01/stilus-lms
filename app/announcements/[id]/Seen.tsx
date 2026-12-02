"use client";

import { useEffect } from "react";
import { markSeen } from "./actions";

// Records that the student has opened the announcements, once the page is on
// screen. The "New" marks stay for this visit and are gone on the next.
export default function Seen({ classroomId }: { classroomId: number }) {
  useEffect(() => {
    void markSeen(classroomId);
  }, [classroomId]);
  return null;
}
