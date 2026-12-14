// The site's icon set, drawn to match the app's look: a line glyph (lucide) in an accent colour, either bare (small
// sizes, next to numbers), on a dark rounded tile (badges, cards, heroes) or on a round token (avatars).
// Content and saved profiles still name the old emoji files (e.g. "rocket_3d.png"); this maps each name to its icon,
// so nothing stored has to change. Names that aren't listed fall back to the image file.
import {
  Award, Banknote, Bird, BookOpen, Bot, Brain, Calculator, Cat, CircleDollarSign, Coins, Crown, Egg, Fish, Flame, Gem,
  Ghost, Glasses, GraduationCap, HeartCrack, Hourglass, Landmark, Lightbulb, Lock, Medal, Orbit, Panda, PartyPopper,
  PawPrint, PiggyBank, Rabbit, Rocket, Sparkles, Sprout, Squirrel, Star, Target, TrendingDown, TrendingUp, Trophy,
  Turtle, Activity, Zap, Layers, Sigma, SquareFunction, TableProperties, SquareTerminal, Database, Workflow, GitMerge, ThumbsUp, CircleAlert, MessageCircleQuestion, Coffee, type LucideIcon,
} from 'lucide-react';

export type Tone = 'green' | 'red' | 'gold' | 'blue' | 'purple' | 'cyan' | 'orange' | 'pink' | 'slate';
export type IconDef = { icon: LucideIcon; tone: Tone; avatar?: boolean };

export const ICONS: Record<string, IconDef> = {
  // rewards and stats
  'high_voltage_3d.png': { icon: Zap, tone: 'gold' }, // XP
  'coin_3d.png': { icon: Coins, tone: 'gold' },
  'fire_3d.png': { icon: Flame, tone: 'orange' }, // streaks, combos
  'hundred_points_3d.png': { icon: Target, tone: 'green' }, // accuracy
  'hourglass_done_3d.png': { icon: Hourglass, tone: 'blue' },
  'crown_3d.png': { icon: Crown, tone: 'gold' },
  'trophy_3d.png': { icon: Trophy, tone: 'gold' },
  'sports_medal_3d.png': { icon: Medal, tone: 'gold' },
  'star_3d.png': { icon: Star, tone: 'gold' },
  'glowing_star_3d.png': { icon: Star, tone: 'gold' },
  'sparkles_3d.png': { icon: Sparkles, tone: 'purple' },
  'locked_3d.png': { icon: Lock, tone: 'slate' },
  // answer feedback: performance up or down
  'thinking_face_3d.png': { icon: MessageCircleQuestion, tone: 'blue' },
  'star-struck_3d.png': { icon: ThumbsUp, tone: 'green' },
  'pensive_face_3d.png': { icon: CircleAlert, tone: 'red' },
  'party_popper_3d.png': { icon: PartyPopper, tone: 'green' },
  'broken_heart_3d.png': { icon: HeartCrack, tone: 'red' },
  // chapters, lessons, tabs
  'books_3d.png': { icon: BookOpen, tone: 'blue' },
  'abacus_3d.png': { icon: Calculator, tone: 'cyan' },
  'rocket_3d.png': { icon: Rocket, tone: 'green' },
  'chart_increasing_3d.png': { icon: Target, tone: 'green' },
  'money_bag_3d.png': { icon: CircleDollarSign, tone: 'gold' },
  'dollar_banknote_3d.png': { icon: Banknote, tone: 'green' },
  'bank_3d.png': { icon: Landmark, tone: 'blue' },
  'light_bulb_3d.png': { icon: Lightbulb, tone: 'gold' },
  'graduation_cap_3d.png': { icon: GraduationCap, tone: 'blue' },
  'brain_3d.png': { icon: Brain, tone: 'purple' },
  'seedling_3d.png': { icon: Sprout, tone: 'green' },
  // database chapters and tools: same tile system as every other icon, so they line up everywhere
  'db_cylinder.svg': { icon: Database, tone: 'blue' },
  'db_terminal.svg': { icon: SquareTerminal, tone: 'green' },
  'db_joins.svg': { icon: GitMerge, tone: 'cyan' },
  'db_nested.svg': { icon: Layers, tone: 'blue' },
  'db_sigma.svg': { icon: Sigma, tone: 'green' },
  'db_function.svg': { icon: SquareFunction, tone: 'purple' },
  'db_trigger.svg': { icon: Workflow, tone: 'orange' },
  'db_normal.svg': { icon: TableProperties, tone: 'red' },
  // avatars: round tokens, one colour each
  'pig_face_3d.png': { icon: PiggyBank, tone: 'pink', avatar: true },
  'fox_3d.png': { icon: Squirrel, tone: 'orange', avatar: true },
  'cat_face_3d.png': { icon: Cat, tone: 'purple', avatar: true },
  'frog_3d.png': { icon: Turtle, tone: 'green', avatar: true },
  'unicorn_3d.png': { icon: Gem, tone: 'pink', avatar: true },
  'dragon_face_3d.png': { icon: Flame, tone: 'red', avatar: true },
  'owl_3d.png': { icon: Bird, tone: 'cyan', avatar: true },
  'panda_3d.png': { icon: Panda, tone: 'slate', avatar: true },
  'tiger_face_3d.png': { icon: PawPrint, tone: 'orange', avatar: true },
  'penguin_3d.png': { icon: Fish, tone: 'blue', avatar: true },
  'lion_3d.png': { icon: Award, tone: 'gold', avatar: true },
  'monkey_face_3d.png': { icon: Rabbit, tone: 'gold', avatar: true },
  'bear_3d.png': { icon: Coffee, tone: 'orange', avatar: true },
  'hatching_chick_3d.png': { icon: Egg, tone: 'gold', avatar: true },
  'robot_3d.png': { icon: Bot, tone: 'blue', avatar: true },
  'alien_monster_3d.png': { icon: Orbit, tone: 'purple', avatar: true },
  'ghost_3d.png': { icon: Ghost, tone: 'slate', avatar: true },
  'smiling_face_with_sunglasses_3d.png': { icon: Glasses, tone: 'green', avatar: true },
};
