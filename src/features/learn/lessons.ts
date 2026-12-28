export interface Algorithm {
  name: string;
  moves: string;
}

export interface Lesson {
  id: string;
  title: string;
  body: string;
  algorithms: Algorithm[];
}

/** The layer-by-layer method. From the second layer on, the cube is held yellow side up. */
export const LESSONS: Lesson[] = [
  {
    id: "white-cross",
    title: "Make a white cross",
    body: "Bring the four white edges around the white centre. The other colour on each edge must also match the centre next to it. There is no fixed sequence here: find a white edge, turn it to the layer opposite white, line up its side colour, then turn that face twice.",
    algorithms: [{ name: "Drop an edge into the cross", moves: "F2" }],
  },
  {
    id: "white-corners",
    title: "Fill in the white corners",
    body: "Hold the cube with the white cross on the bottom. Place a white corner in the top layer, directly above its slot at the front right. Repeat this sequence until the corner sits in the slot with white facing down. It takes six rounds at most.",
    algorithms: [{ name: "Insert a corner", moves: "R U R' U'" }],
  },
  {
    id: "second-layer",
    title: "Solve the middle layer",
    body: "Find an edge in the top layer with no yellow on it. Turn the top until its side colour matches a centre, and hold that face toward you. Then send the edge down to the right or to the left.",
    algorithms: [
      { name: "Send it right", moves: "U R U' R' U' F' U F" },
      { name: "Send it left", moves: "U' L' U L U F U' F'" },
    ],
  },
  {
    id: "yellow-cross",
    title: "Make a yellow cross",
    body: "Look only at the yellow edges on top. With a line, hold it left to right and do this once. With an L shape, hold it at the back left and do it twice. With only a dot, do it once, then follow the L shape step.",
    algorithms: [{ name: "Orient the edges", moves: "F R U R' U' F'" }],
  },
  {
    id: "yellow-edges",
    title: "Match the yellow edges to the sides",
    body: "Turn the top until at least two edges match their side centres. If those two are next to each other, hold them at the back and the right. If they are opposite, do the sequence once from any side and look again.",
    algorithms: [{ name: "Swap two edges", moves: "R U R' U R U2 R' U" }],
  },
  {
    id: "place-corners",
    title: "Put the last corners in place",
    body: "Find a corner that is already in the right spot, even if it is twisted, and hold it at the front right. This sequence cycles the other three. Repeat until all four are home. If none is in place, do it once from any side first.",
    algorithms: [{ name: "Cycle three corners", moves: "U R U' L' U R' U' L" }],
  },
  {
    id: "twist-corners",
    title: "Twist the last corners",
    body: "Hold an unsolved corner at the front right. Repeat this sequence until its yellow faces up. The rest of the cube will look broken, which is expected. Then turn only the top to bring the next unsolved corner to the front right, and repeat. A final turn of the top finishes the cube.",
    algorithms: [{ name: "Twist a corner", moves: "R' D' R D" }],
  },
];
