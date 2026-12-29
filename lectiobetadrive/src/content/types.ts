export interface TestQuestion {
  ask: string;
  right: string;
  wrong: [string, string];
}

/** Texts written for Lectio in each language: nothing here comes from a published book. */
export interface Content {
  /** "#" and "##" open chapters and sections; every other line is a paragraph. */
  demo: { title: string; text: string };
  test: { title: string; text: string; questions: TestQuestion[] };
  /** Steps of the sentence played above the sun on the first visit. */
  hero: string[];
}
