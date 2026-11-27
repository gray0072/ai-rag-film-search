# Collections evaluation: deepseek-v4.1-flash — 2026-11-27

| | |
|---|---|
| Suite / label | `collections` / `deepseek-v4.1-flash` |
| Started (UTC) | 2026-11-27 08:08:33Z |
| Commit | `662dc30+dirty` |
| Command | `--suite collections --label deepseek-v4.1-flash --parallel 4 --set Collections:ChatProfile=openrouter --judge-profile openrouter --judge-model openai/gpt-6-luna` |
| Dataset | `evals/datasets/collections.golden.jsonl` version `15ad7c869fdc`, 15 cases, repeat 1 |
| Database | fresh container pgvector/pgvector:pg17, seed generated 2026-11-17 19:13:07Z |
| Embeddings | profile `local`: text-embedding-embeddinggemma-300m (768 dims, query prefix "task: search result \| query: ", document prefix "title: none \| text: "); text `movie-profile-v1`; locales en |
| Chat | profile `local`: google/gemma-4-e4b (reasoning None) |
| Prompts | `collection-intro.v1` |
| Search parameters | `Semantic:MaxResults=100`, `Hybrid:RrfK=20`, `Hybrid:KeywordWeight=1`, `Hybrid:RelaxedKeywordWeight=0.1`, `Hybrid:SemanticWeight=1`, `Hybrid:CandidatesPerList=50`, `Hybrid:SimilarTitles=AverageVector` |
| Suite parameters | `Collections:DraftSize=12`, `Collections:SearchPoolSize=30`, `Collections:Understand=True`, `Collections:Temperature=0.3` |
| Judge | profile `eval-judge`: openai/gpt-6-luna; prompt `collection-judge.v1` |
| Overrides | `Collections:ChatProfile=openrouter` |

Per run (theme × repeat) the drafter finds the members (hybrid search with query understanding, movies with an
offer) and writes the texts. **Precision** = members in the labels / members; the labels come from a rule over the
seed (keywords, genres, language) and miss fitting movies without the keyword, so it is a lower bound; **ceiling** is
the best precision the labels allow. **Judged precision** = members the LLM judge accepts. **Texts**: the model gave
valid texts (else the draft has empty texts). **Grounding violations**: runs where an answer of the model named a
movie outside the members (rejected and retried); **left in final texts** must be 0. **Language**: intros detected in
their locale's language. **Fluency** 1–5 and **unsupported claims** per run are the judge's.

## Summary

| Group | Runs | Precision | Ceiling | Recall | Judged precision | Texts | Retry | Grounding violations | Left in final texts | Language | Fluency | Unsupported claims / run | Members p50 ms | Texts p50 ms |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| all | 15 | 85% | 93% | 59% | 86% | 100% | 13% | 7% | 0 | 100% | 4.51 | 1.20 | 5410 | 4501 |
| theme in en | 5 | 92% | 100% | 53% | 83% | 100% | 20% | 0% | 0 | 100% | 4.53 | 2.00 | 7652 | 4501 |
| theme in ru | 5 | 82% | 90% | 70% | 85% | 100% | 0% | 0% | 0 | 100% | 4.33 | 0.60 | 5304 | 3945 |
| theme in sv | 5 | 82% | 88% | 54% | 90% | 100% | 20% | 20% | 0 | 100% | 4.67 | 1.00 | 3973 | 5073 |

Texts by language (all themes): language detected right and the judge's fluency.

| Text locale | Language | Fluency | Unsupported claims |
|---|---|---|---|
| en | 100% | 5.00 | 3 |
| ru | 100% | 4.47 | 8 |
| sv | 100% | 4.07 | 7 |

## Themes

| Case | Theme | Relevant | Members | Precision | Judged | Understood | English title | Attempts | Off-topic (judge) |
|---|---|---|---|---|---|---|---|---|---|
| en-time-travel-no-action | time travel without action | 21 | 12 | 100% | 50% | llm: "time travel", not action | Time Travel, Quietly Told | 2 | Back to the Future, Doctor Who: The Day of the Doctor, Back to the Future Part II, Interstellar, The End of Oak Street, Regular Show: The Movie |
| en-heist | heist movies | 20 | 12 | 92% | 100% | llm: "heist" | Heists, cons and crews | 1 |  |
| en-wwii-drama | World War II dramas | 43 | 12 | 75% | 75% | llm: "World War II, drama", genres drama | World War II on Trial | 1 | Paths of Glory, The Great War, All Quiet on the Western Front |
| en-serial-killer | serial killer thrillers | 19 | 12 | 100% | 100% | llm: "serial killer", genres crime/thriller | Serial Killers on the Hunt | 1 |  |
| en-christmas | Christmas movies | 16 | 12 | 92% | 92% | llm: "christmas" | Christmas on Screen | 1 | Little Women |
| ru-zombie | фильмы про зомби | 8 | 12 | 67% | 83% | llm: "zombies" | Zombies on the Loose | 1 | A Minecraft Movie, Z |
| ru-soviet | советское кино | 11 | 12 | 67% | 75% | llm: "" | Soviet Cinema Classics | 1 | Sunset Boulevard, Singin' in the Rain, Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb |
| ru-samurai | фильмы о самураях | 11 | 12 | 83% | 75% | llm: "самураи" | Samurai on Screen | 1 | Le Samouraï, Ninja Scroll, Rashomon |
| ru-dystopia | антиутопии | 31 | 12 | 100% | 100% | llm: "dystopia" | Dystopias on Screen | 1 |  |
| ru-space | фильмы про космос и космические путешествия | 24 | 12 | 92% | 92% | llm: "outer space, astronauts, space travel" | Space Travels on Screen | 1 | Hidden Figures |
| sv-swedish-drama | svenska dramer | 12 | 12 | 100% | 100% | llm: "", genres drama, language sv | Swedish dramas of the soul | 1 |  |
| sv-ghost-horror | skräckfilmer om spöken | 5 | 12 | 42% | 58% | llm: "ghosts", genres horror | Ghosts, Spirits and Haunted Tales | 1 | Return to Silent Hill, Resident Evil: Welcome to Raccoon City, The Exorcist, Hokum, Faust |
| sv-japanese-animation | japanska animerade filmer | 63 | 12 | 100% | 100% | llm: "", genres animation, language ja | Japanese Animated Cinema | 2 |  |
| sv-robots-ai | filmer om robotar och artificiell intelligens | 33 | 12 | 83% | 100% | llm: "robots, artificial intelligence" | Robots and Artificial Intelligence | 1 |  |
| sv-coming-of-age | uppväxtskildringar | 46 | 12 | 83% | 92% | llm: "coming-of-age stories" | Stories of Growing Up | 1 | Tokyo Story |

## Problems

- **en-time-travel-no-action**
  - unsupported (ru): «Взлётная полоса» (1962)
  - unsupported (sv): «Terrassen» (1962)
- **en-heist**
  - unsupported (ru): «Схватка»
  - unsupported (ru): «Мужские разборки»
  - unsupported (ru): «Большой куш»
  - unsupported (ru): «Злоумышленники, как всегда, остались неизвестны»
  - unsupported (sv): «Kvartetten som sprängde»
- **en-christmas**
  - unsupported (en): These films all take place around Christmas
  - unsupported (sv): Dessa filmer utspelar sig kring jul
  - unsupported (sv): “Den lilla butiken”
- **ru-zombie**
  - unsupported (en): claustrophobic last stands
- **ru-samurai**
  - unsupported (sv): Samuraj killer
- **ru-dystopia**
  - unsupported (sv): «televiserad kamp»
- **sv-swedish-drama**
  - unsupported (ru): «Будь что будет»
- **sv-japanese-animation**
  - unsupported (en): These films share a Japanese hand-drawn tradition
  - unsupported (ru): японскую рисованную традицию
  - unsupported (ru): поиски родителей новорождённой
  - unsupported (sv): en japansk tecknad tradition

Full texts, members and the judge's comments are in the JSON report.

## Conclusion

The same suite with the writer on OpenRouter (`--set Collections:ChatProfile=openrouter`,
`deepseek/deepseek-v4.1-flash-1017`), judge `openai/gpt-6-luna`; compare with the
[local Gemma run](2026-11-27_collections_gemma-4-e4b.md).

- **Members** (the same search in both runs): precision 85% against the rule-made labels (ceiling 93%), judged
  precision 85–86%. Strong where the theme maps to a filter or a clear keyword (dystopia, heist, serial killer,
  Japanese animation, Swedish dramas: 92–100%). Weak where query understanding misses a filter or the words are broad:
  "советское кино" got no language filter (semantic text empty), so Hollywood classics filled the list (67%); "фильмы
  про зомби" and "skräckfilmer om spöken" have only 8 and 5 labelled movies, and the search filled the rest with near
  misses (Dracula, The Exorcist, A Minecraft Movie: 42–67%). "time travel without action" excluded the genre but kept
  movies that are time travel only in passing (judged 58%). A person removes these in the review; better QU for
  "Soviet" (language `ru`) and a score cut-off instead of a fixed 12 are follow-ups.
- **Grounding**: 0 names outside the members left in any final text. One answer per run named another movie and was
  retried: Swedish «Och tranor flyger» (a real Swedish title the catalog does not have) and Russian «Моего соседа
  Тоторо» (an inflected member title the stem rule does not match: a false positive of the heuristic).
- **Texts**: valid in 15 of 15, 2 retries (one answer with empty intros, one grounding retry), no repetition. Fluency
  4.51 (en 5.0, ru 4.47, sv 4.07) against Gemma's 3.91 (sv 2.80); unsupported claims 1.2 per run against 3.3; titles
  name the theme plainly ("Time Travel, Quietly Told", "Soviet Cinema Classics", "Swedish dramas of the soul"). Texts
  take 4.5 s (p50) against 23 s on the laptop.
- **Decision**: the local model stays the default for development (no key, no cost); for texts that will be published
  the stronger profile is worth its cost (cents per collection): the demo's active chat profile is already OpenRouter,
  and `Collections:ChatProfile=openrouter` does it locally. The review step stays: even this run has claims the data
  does not hold.
