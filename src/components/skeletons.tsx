import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";

const Bar = ({ width = "100%", height = 14 }: { width?: string | number; height?: number }) => (
  <Skeleton variant="rounded" animation="wave" width={width} height={height} />
);

const Heading = ({ lines = 2 }: { lines?: number }) => (
  <Box sx={{ display: "grid", gap: 2 }}>
    <Bar width="45%" height={26} />
    {Array.from({ length: lines }, (_, i) => <Bar key={i} width={i === lines - 1 ? "70%" : "100%"} />)}
  </Box>
);

const Grid = ({ columns, count, height = 36, gap = 2 }: { columns: number; count: number; height?: number; gap?: number }) => (
  <Box sx={{ display: "grid", gridTemplateColumns: `repeat(${columns}, 1fr)`, gap }}>
    {Array.from({ length: count }, (_, i) => <Bar key={i} height={height} />)}
  </Box>
);

/** Shaped like the panel that is about to appear, so nothing shifts when it fills in. */
export function PanelSkeleton({ path }: { path: string }) {
  if (path === "/studio") {
    return (
      <>
        <Heading />
        <Box sx={{ display: "grid", gap: 2 }}><Grid columns={2} count={2} /><Grid columns={3} count={3} /></Box>
        <Box sx={{ display: "grid", gap: 2 }}><Bar width={48} /><Grid columns={6} count={18} height={34} gap={1} /></Box>
        <Box sx={{ display: "grid", gap: 3 }}><Bar width={72} /><Bar height={210} /></Box>
      </>
    );
  }
  if (path === "/scan") {
    return <><Heading /><Grid columns={6} count={6} height={64} gap={1.5} /><Heading /><Grid columns={1} count={2} /></>;
  }
  if (path === "/editor") {
    return <><Heading lines={3} /><Grid columns={6} count={6} height={62} /><Bar width="65%" /><Bar height={42} /><Grid columns={2} count={2} /><Bar height={36} /></>;
  }
  return <><Heading lines={1} /><Grid columns={1} count={3} /></>;
}

export function ArticleSkeleton() {
  return (
    <>
      <Box sx={{ display: "grid", gap: 4 }}><Bar width="60%" height={52} /><Bar height={18} /><Bar width="80%" height={18} /></Box>
      <Box sx={{ display: "grid", gap: 4 }}><Bar width="40%" height={26} /><Bar /><Bar width="85%" /><Bar width="75%" /></Box>
      <Box sx={{ display: "grid", gap: 4 }}><Bar width="35%" height={26} /><Bar /><Bar width="90%" /><Grid columns={1} count={6} height={28} /></Box>
    </>
  );
}
