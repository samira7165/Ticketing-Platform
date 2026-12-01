# Delta Chorus

*The generative art system behind Cholo Bangladesh. Implemented in `src/lib/delta.ts`, `src/components/DeltaField.tsx` and `src/components/PassArt.tsx`.*

## Philosophy

A crowd singing one song behaves like a river delta. Thousands of separate voices, each wandering on its own, are pulled by the same slope toward the same sea, and in that shared pull they braid: currents split around nothing, rejoin, thicken into channels and thin into silt. Delta Chorus treats every voice as a particle and every song as a slope. Nothing is drawn by hand. The picture is only ever the evidence of the motion, the wake left by a crowd that never stops moving.

The field is the score. A downstream bias tilts every particle toward the stage, and a domain-warped gradient noise, noise sampled through other noise, bends that bias into the slow meanders of real water. Two octaves are enough: one for the river's course, one for the eddies along its banks. A second, stretched noise supplies the channels: every particle is drawn toward that noise's zero-contours, a network of lines that meander, fork and rejoin on their own, so voices pool into braided streams instead of drizzling evenly. The warp strength is the most delicate number in the system. Too little and the currents run straight like rain; too much and the braid dissolves into fog. It has been tuned by long iteration to the narrow band where channels visibly split and rejoin, which is where a delta, and a chorus, comes alive.

The beat is a wavefront. Every bar, a ring expands from a point slightly off the centre of the composition, the way the disc sits off-centre on the flag, and every particle the ring passes is shoved outward and flares from GP blue into sun yellow before the field reclaims it. The ring does not draw itself. You only see it through the crowd that it moves, the way you see a bass drop through a field of raised hands. Touch and scroll feed the same system: a tap drops a beat where your finger lands, and the speed of your scroll becomes the energy of the crowd.

Colour comes from speed, not position. Slow particles sit in deep indigo, cruising ones in Grameenphone blue, and only the fastest, those just hit by a beat, burn sun yellow, with paper-white reserved for the rare peak. Trails decay a little each frame against the ink ground, so the image is a short memory of the last second of motion and never settles into a still. Every palette step, alpha and decay rate is set so that the density map reads as one coherent material rather than a noise test.

Every pass is a seed. Hash a pass ID and you get a field, a disc position and a palette for that night, then let strands fall from a single horizontal line, the matra that every Bangla letter hangs from, and integrate them through the field. Where the strands cross the disc they change colour, so the disc appears only as a region the river runs through. The same ID always produces the same art; no two people at the gate carry the same ticket. The algorithm should feel like it took countless careful revisions by someone at the top of computational craft: restrained, exact, and alive.

## Conceptual thread

The delta (Padma, Jamuna and Meghna braiding into the Bay), the off-centre disc of the flag, and the matra line of Bangla script. None of them is drawn literally. Someone who knows will feel them. Everyone else just sees a crowd made of light.

## Parameters

| Parameter | Hero | Pass art | What it controls |
|---|---|---|---|
| seed | fixed per page load | hash of pass ID | field, disc position, palette |
| flow angle | 1.25 rad (down, leaning right) | 1.57 rad (straight down) | where the river runs |
| noise scale | 1.6 | 2.2 | width of the meanders |
| warp | 0.9 | 1.1 | how much the channels braid |
| channel pull | zero-contours of a second noise, scale 2.4 | n/a | how tightly voices pool into channels |
| particles / strands | area ÷ 900, max 1000 (max 520 on phones) | one strand per 2.4 px × up to 260 steps | density |
| trail decay | 0.045 per frame | n/a (static) | memory of motion |
| beat | every 1.25 s (96 bpm, every second beat) | n/a | wavefront rhythm |
