/**
 * Creative concept fixtures for tests (PRD §8 — deterministic mocked-Hermes
 * strategy). Never written into production collections.
 */

import type { CriterionScores } from "@trendy/creative";

export type ConceptFixture = {
  id: string;
  name: string;
  scores: CriterionScores;
};

/** 6 low-res concepts per brand variant (PRD §4.5 — 6 concepts/brand). */
export const CONCEPT_FIXTURES: ConceptFixture[] = [
  {
    id: "concept_01",
    name: "Minimalist wordmark",
    scores: {
      originality: 8,
      surprise: 6,
      idea_diversity: 7,
      brand_fit: 9,
      persuasiveness: 7,
      performance_potential: 8,
      style_polish: 9,
    },
  },
  {
    id: "concept_02",
    name: "Retro badge",
    scores: {
      originality: 7,
      surprise: 8,
      idea_diversity: 6,
      brand_fit: 8,
      persuasiveness: 8,
      performance_potential: 7,
      style_polish: 8,
    },
  },
  {
    id: "concept_03",
    name: "Hand-drawn mascot",
    scores: {
      originality: 9,
      surprise: 9,
      idea_diversity: 8,
      brand_fit: 6,
      persuasiveness: 7,
      performance_potential: 6,
      style_polish: 7,
    },
  },
  {
    id: "concept_04",
    name: "Typography hero",
    scores: {
      originality: 7,
      surprise: 5,
      idea_diversity: 6,
      brand_fit: 8,
      persuasiveness: 6,
      performance_potential: 7,
      style_polish: 8,
    },
  },
  {
    id: "concept_05",
    name: "Editorial photo collage",
    scores: {
      originality: 8,
      surprise: 7,
      idea_diversity: 9,
      brand_fit: 7,
      persuasiveness: 8,
      performance_potential: 8,
      style_polish: 9,
    },
  },
  {
    id: "concept_06",
    name: "Bold geometric pattern",
    scores: {
      originality: 6,
      surprise: 7,
      idea_diversity: 5,
      brand_fit: 7,
      persuasiveness: 6,
      performance_potential: 6,
      style_polish: 8,
    },
  },
];

/** 3 brand variants covering conservative / catchy / aggressive tones (PRD §4.5). */
export const BRAND_VARIANT_FIXTURES = [
  {
    name: "Field & Hearth",
    slug: "field-hearth",
    tone: "conservative" as const,
    logo: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200",
    colors: ["#2F4F4F", "#D2B48C", "#F5F0E6"],
  },
  {
    name: "Giftloop",
    slug: "giftloop",
    tone: "catchy" as const,
    logo: "https://images.unsplash.com/photo-1513151233558-d860c5398176?w=200",
    colors: ["#E63946", "#F1FAEE", "#1D3557"],
  },
  {
    name: "Festivolt",
    slug: "festivolt",
    tone: "aggressive" as const,
    logo: "https://images.unsplash.com/photo-1557672172-298e090bd0f1?w=200",
    colors: ["#000000", "#FF003C", "#F5F5F5"],
  },
];

/** Concept score fixtures for `scoreConcept` evaluation tests. */
export function getConceptFixtures(): ConceptFixture[] {
  return CONCEPT_FIXTURES.map((c) => ({ ...c, scores: { ...c.scores } }));
}
