/**
 * Panda Scribble's word list: everyday things that are fun to draw, in three
 * levels. Written for this game (plain words, no third-party list).
 */

const EASY = `
apple banana cherry grape lemon orange pear pineapple strawberry watermelon carrot corn mushroom pumpkin tomato potato
egg bread cake cookie donut pizza burger sandwich ice-cream lollipop candy cheese milk tea coffee soup noodles rice
cat dog fish bird duck frog snake turtle rabbit mouse pig cow horse sheep chicken owl bee butterfly spider snail ant
whale shark octopus crab starfish jellyfish penguin elephant giraffe lion tiger monkey bear panda zebra camel kangaroo
sun moon star cloud rain snow rainbow tree flower leaf grass mountain river sea beach island volcano
house door window roof chair table bed lamp clock cup plate spoon fork knife bottle box bag key lock
ball kite balloon book pencil crayon scissors glue paper envelope gift candle umbrella hat shoe sock glasses ring
car bus train boat ship plane rocket bicycle truck tractor helicopter
heart smile eye nose ear hand foot tooth hair
phone computer television camera guitar drum piano bell
`;

const MEDIUM = `
avocado broccoli coconut eggplant pepper onion garlic peanut popcorn pancake waffle cupcake pretzel taco sushi dumpling
croissant muffin chocolate honey jam juice smoothie lemonade
hedgehog squirrel raccoon fox wolf deer moose owl parrot flamingo peacock swan seahorse dolphin seal walrus lobster
dragonfly ladybug caterpillar scorpion bat beaver koala sloth hippo rhino crocodile chameleon gorilla llama ostrich
igloo castle tent lighthouse windmill bridge tower pyramid temple fountain skyscraper barn garage chimney fence ladder
backpack suitcase wallet necklace bracelet crown helmet scarf mitten jacket boots sandals pajamas apron bowtie
toothbrush comb mirror pillow blanket sofa bathtub shower toilet sink fridge oven kettle toaster blender microwave
hammer saw screwdriver wrench shovel rake broom bucket hose magnet battery lightbulb flashlight compass map telescope
microscope globe calculator keyboard headphones microphone robot drone satellite
skateboard scooter rollerskates surfboard sled parachute hot-air-balloon submarine ambulance firetruck taxi tram
anchor sword shield bow arrow cannon treasure flag trophy medal
football basketball tennis bowling golf karate swimming boxing
snowman sandcastle campfire fireworks tornado lightning waterfall cactus palm-tree mushroom-house
dinosaur dragon unicorn mermaid ghost wizard pirate ninja astronaut alien vampire zombie
guitarist painter chef doctor firefighter farmer gardener
birthday wedding picnic party circus zoo museum library hospital school
`;

const HARD = `
fireplace staircase escalator elevator treehouse greenhouse aquarium carousel ferris-wheel rollercoaster trampoline
seesaw swing hammock scarecrow mailbox doorbell traffic-light crosswalk parking-lot gas-station vending-machine
lawnmower wheelbarrow chainsaw sewing-machine typewriter jukebox gramophone accordion harp violin trumpet saxophone
xylophone tambourine harmonica bagpipes
chess dice dominoes puzzle yo-yo kaleidoscope hourglass stopwatch sundial thermometer barometer
snorkel scuba-diver lifeguard tightrope juggler magician acrobat ventriloquist mime
blacksmith astronomer archaeologist beekeeper lumberjack plumber electrician
photosynthesis gravity eclipse constellation meteor black-hole galaxy aurora
sneeze hiccup yawn snore whisper shiver tickle hug wink
homework daydream nightmare deadline vacation traffic queue
recycle pollution earthquake avalanche tsunami hurricane drought
jellyfish-sting sunburn brain-freeze bed-head
selfie emoji password wifi spam podcast vlog
time-machine invisibility teleport superhero sidekick villain
haunted-house pirate-ship space-station underwater-city
toothpaste shampoo deodorant sunscreen bandage crutches wheelchair stethoscope x-ray
cheerleader conductor referee goalkeeper
waterslide bumper-cars hot-dog cotton-candy candy-apple
`;

const split = (s: string) =>
  [...new Set(s.split(/\s+/).filter(Boolean))].map((w) => w.replace(/-/g, " "));

export const WORDS = {
  easy: split(EASY),
  medium: split(MEDIUM),
  hard: split(HARD),
} as const;

export type Difficulty = keyof typeof WORDS | "mixed";
export const DIFFICULTIES: Difficulty[] = ["easy", "medium", "hard", "mixed"];
export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: "Easy", medium: "Medium", hard: "Hard", mixed: "Mixed" };

/** Three different words to choose from, drawn with a seeded random function. */
export function wordChoices(difficulty: Difficulty, rand: () => number, avoid: string[] = []): string[] {
  const pools = difficulty === "mixed" ? [WORDS.easy, WORDS.medium, WORDS.hard] : [WORDS[difficulty], WORDS[difficulty], WORDS[difficulty]];
  const out: string[] = [];
  for (const pool of pools) {
    for (let tries = 0; tries < 50; tries++) {
      const w = pool[Math.floor(rand() * pool.length)];
      if (!out.includes(w) && !avoid.includes(w)) {
        out.push(w);
        break;
      }
    }
  }
  return out;
}
