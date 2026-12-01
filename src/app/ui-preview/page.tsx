import { notFound } from "next/navigation";
import { PreviewWorkbench } from "@/components/ui-preview/preview-workbench";

export default function UiPreviewPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }
  return <PreviewWorkbench />;
}
