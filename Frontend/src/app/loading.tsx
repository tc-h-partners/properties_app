import ScreenLoader from "@/components/ui/ScreenLoader";

export default function Loading() {
  return (
    <ScreenLoader
      variant="full"
      label="Loading Adviser Portal"
      sublabel="Preparing your workspace..."
    />
  );
}
