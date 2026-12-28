import type { Metadata } from "next";
import { Learn } from "@/features/learn/learn";

export const metadata: Metadata = { title: "Learn", description: "Cube notation and a beginner's method, demonstrated in 3D." };
export default function Page() {
  return <Learn />;
}
