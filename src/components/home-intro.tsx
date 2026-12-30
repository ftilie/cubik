"use client";

import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { Camera, Shuffle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { scramble } from "@/features/playback/session";
import { Actions } from "./actions";

/**
 * The words and buttons on the home page. The loading state shows them too: on a phone their
 * height decides where the cube goes, so without them it would set off for the wrong place.
 */
export function HomeIntro() {
  const router = useRouter();
  return (
    <>
      <Typography variant="h1">Scramble. Explore. Solve.</Typography>
      <Typography color="textSecondary" sx={{ maxWidth: 420 }}>
        Photograph your Rubik’s Cube and follow the solution one turn at a time, in 22 moves or fewer.
      </Typography>
      <Actions>
        <Button component={Link} href="/scan" variant="contained" size="large" startIcon={<Camera size={17} />}>Solve my cube</Button>
        <Button variant="outlined" size="large" startIcon={<Shuffle size={17} />} onClick={() => { void scramble(); router.push("/studio"); }}>Scramble one</Button>
      </Actions>
    </>
  );
}
