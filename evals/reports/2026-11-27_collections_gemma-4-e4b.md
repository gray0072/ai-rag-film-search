# Collections evaluation: gemma-4-e4b — 2026-11-27

| | |
|---|---|
| Suite / label | `collections` / `gemma-4-e4b` |
| Started (UTC) | 2026-11-27 08:01:46Z |
| Commit | `662dc30+dirty` |
| Command | `--suite collections --label gemma-4-e4b --parallel 2 --judge-profile openrouter --judge-model openai/gpt-6-luna` |
| Dataset | `evals/datasets/collections.golden.jsonl` version `15ad7c869fdc`, 15 cases, repeat 1 |
| Database | fresh container pgvector/pgvector:pg17, seed generated 2026-11-17 19:13:07Z |
| Embeddings | profile `local`: text-embedding-embeddinggemma-300m (768 dims, query prefix "task: search result \| query: ", document prefix "title: none \| text: "); text `movie-profile-v1`; locales en |
| Chat | profile `local`: google/gemma-4-e4b (reasoning None) |
| Prompts | `collection-intro.v1` |
| Search parameters | `Semantic:MaxResults=100`, `Hybrid:RrfK=20`, `Hybrid:KeywordWeight=1`, `Hybrid:RelaxedKeywordWeight=0.1`, `Hybrid:SemanticWeight=1`, `Hybrid:CandidatesPerList=50`, `Hybrid:SimilarTitles=AverageVector` |
| Suite parameters | `Collections:DraftSize=12`, `Collections:SearchPoolSize=30`, `Collections:Understand=True`, `Collections:Temperature=0.3` |
| Judge | profile `eval-judge`: openai/gpt-6-luna; prompt `collection-judge.v1` |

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
| all | 15 | 85% | 93% | 59% | 85% | 100% | 27% | 7% | 0 | 100% | 3.91 | 3.27 | 5171 | 22796 |
| theme in en | 5 | 92% | 100% | 53% | 83% | 100% | 20% | 0% | 0 | 100% | 3.93 | 0.40 | 6566 | 23906 |
| theme in ru | 5 | 82% | 90% | 70% | 80% | 100% | 40% | 20% | 0 | 100% | 3.93 | 3.40 | 4861 | 22737 |
| theme in sv | 5 | 82% | 88% | 54% | 92% | 100% | 20% | 0% | 0 | 100% | 3.87 | 6.00 | 5171 | 18890 |

Texts by language (all themes): language detected right and the judge's fluency.

| Text locale | Language | Fluency | Unsupported claims |
|---|---|---|---|
| en | 100% | 5.00 | 14 |
| ru | 100% | 3.93 | 15 |
| sv | 100% | 2.80 | 20 |

## Themes

| Case | Theme | Relevant | Members | Precision | Judged | Understood | English title | Attempts | Off-topic (judge) |
|---|---|---|---|---|---|---|---|---|---|
| en-time-travel-no-action | time travel without action | 21 | 12 | 100% | 58% | llm: "time travel", not action | Exploring the Fabric of Time Through Film | 1 | Doctor Who: The Day of the Doctor, Back to the Future Part II, Interstellar, The End of Oak Street, Regular Show: The Movie |
| en-heist | heist movies | 20 | 12 | 92% | 100% | llm: "heist" | Master Heists and Criminal Caper Adventures | 1 |  |
| en-wwii-drama | World War II dramas | 43 | 12 | 75% | 75% | llm: "World War II, drama", genres drama | Dramas of Conflict and Survival Through War | 1 | Paths of Glory, The Great War, All Quiet on the Western Front |
| en-serial-killer | serial killer thrillers | 19 | 12 | 100% | 100% | llm: "serial killer", genres crime/thriller | Masterpieces of Serial Killer Thrillers | 2 |  |
| en-christmas | Christmas movies | 16 | 12 | 92% | 83% | llm: "christmas" | Festive Magic and Holiday Spirit Through Film | 1 | The Shop Around the Corner, Little Women |
| ru-zombie | фильмы про зомби | 8 | 12 | 67% | 58% | llm: "zombies" | Survival Against Outbreaks and Infected Threats | 2 | A Minecraft Movie, Z, Evil Dead Burn, Dracula, Ghosts |
| ru-soviet | советское кино | 11 | 12 | 67% | 67% | llm: "" | Soviet Cinema Masterpieces Drama and History | 2 | Sunset Boulevard, Singin' in the Rain, Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb, Modern Times |
| ru-samurai | фильмы о самураях | 11 | 12 | 83% | 75% | llm: "самураи" | Epic Tales of Samurai Warriors and Honor | 1 | Le Samouraï, Ninja Scroll, Rashomon |
| ru-dystopia | антиутопии | 31 | 12 | 100% | 100% | llm: "dystopia" | Stories of Dystopian Futures and Societal Collapse | 1 |  |
| ru-space | фильмы про космос и космические путешествия | 24 | 12 | 92% | 100% | llm: "outer space, astronauts, space travel" | Journeys Through Space and Beyond | 1 |  |
| sv-swedish-drama | svenska dramer | 12 | 12 | 100% | 100% | llm: "", genres drama, language sv | Introspective Dramas of Memory and Relationships | 1 |  |
| sv-ghost-horror | skräckfilmer om spöken | 5 | 12 | 42% | 58% | llm: "ghosts", genres horror | Tales of Ghosts and Supernatural Dread | 2 | Return to Silent Hill, Resident Evil: Welcome to Raccoon City, The Exorcist, Hokum, Faust |
| sv-japanese-animation | japanska animerade filmer | 63 | 12 | 100% | 100% | llm: "", genres animation, language ja | Journeys Through Japanese Animated Worlds | 1 |  |
| sv-robots-ai | filmer om robotar och artificiell intelligens | 33 | 12 | 83% | 100% | llm: "robots, artificial intelligence" | Stories of Robots and Artificial Intelligence | 1 |  |
| sv-coming-of-age | uppväxtskildringar | 46 | 12 | 83% | 100% | llm: "coming-of-age stories" | Stories of Growing Up and Finding Yourself | 1 |  |

## Problems

- **en-heist**
  - unsupported (ru): «одержимый мастер-воровник Нил МакКолли преследует детектив Винсент Ханна» — в каталоге детектив преследует МакКолли, а не наоборот
- **en-serial-killer**
  - unsupported (sv): "När lammen tystnar" — catalog gives only the English original title
- **ru-samurai**
  - unsupported (en): "these films immerse you in a world defined by the sword"
  - unsupported (en): "These films showcase the depth of samurai life"
  - unsupported (en): "confronting personal demons"
  - unsupported (ru): «эти фильмы погружают вас в мир, определяемый мечом»
  - unsupported (ru): «Эти фильмы демонстрируют глубину жизни самураев»
  - unsupported (ru): «противостояния личным демонам»
  - unsupported (sv): "samurajandet"
  - unsupported (sv): "dessa filmer ... en värld definierad av svärdet"
  - unsupported (sv): "Dessa filmer visar djupet i samurajlivet"
  - unsupported (sv): "konfrontation med personliga demoner"
- **ru-dystopia**
  - unsupported (en): artificial intelligence taking over
  - unsupported (en): The Hunger Games (2012) ... offering ... what comes after civilization's supposed peak
  - unsupported (ru): искусственного интеллекта, захватывающего власть
  - unsupported (ru): «Матрица» (1999) и «Голодные игры» (2012), предлагая разнообразные видения того, что наступит после предполагаемого расцвета цивилизации
  - unsupported (sv): artificiell intelligens som tar över
  - unsupported (sv): The Hunger Games (2012) ... olika visioner av vad som kommer efter civilisationens antagna höjdpunkt
- **ru-space**
  - unsupported (sv): interstellära resor genom vält
- **sv-swedish-drama**
  - unsupported (en): These films suit an evening for deep contemplation
  - unsupported (en): The narratives often delve into strained relationships, confronting characters with issues of identity, loss, and the passage of time
  - unsupported (en): These cinematic explorations touch upon themes of aging, marital strain, and confronting mortality across various eras
  - unsupported (ru): Эти фильмы подойдут для вечера в атмосфере глубоких размышлений
  - unsupported (ru): Повествования часто углубляются в напряженные отношения, сталкивая персонажей с проблемами идентичности, утраты и течения времени
  - unsupported (ru): Эти кинематографические изыскания затрагивают темы старения, брачных трудностей и столкновения с конечностью во времени
  - unsupported (sv): Dessa filmer passar en kväll för eftertänksamhet, perfekt för att utforska livets svåra passager
  - unsupported (sv): Berättelserna gräver ofta djupt i ansträngda relationer, konfronterar karaktärer med frågor om identitet, förlust och tidens gång
  - unsupported (sv): Dessa filmiska utforskningar berör teman kring åldrande, äktenskapliga spänningar och mötet med dödligheten över olika epoker
- **sv-japanese-animation**
  - unsupported (sv): Resorterna genom japansk animation
  - unsupported (sv): coming-of-age-berättelser
  - unsupported (sv): spökrikets mysterier
- **sv-coming-of-age**
  - unsupported (en): pivotal moments of youth
  - unsupported (en): bittersweet essence of coming of age
  - unsupported (en): quiet revelations in Call Me by Your Name
  - unsupported (en): familial dynamics seen in Little Women
  - unsupported (en): perfect for a thoughtful, reflective evening watch
  - unsupported (en): more explorations of young lives
  - unsupported (ru): ключевых моментах юности
  - unsupported (ru): горько-сладкую суть взросления
  - unsupported (ru): тихие откровения в фильме «Назови меня своим именем»
  - unsupported (ru): семейная динамика из «Маленькие Женщины»
  - unsupported (ru): идеально подходящие для задумчивого вечера
  - unsupported (ru): большего числа размышлений о юной жизни
  - unsupported (sv): avgörande ögonblicken av ungdom
  - unsupported (sv): den bittersöta essensen av att växa upp
  - unsupported (sv): de tysta uppenbarelserna i Call Me by Your Name
  - unsupported (sv): familjedynamiken i Little Women
  - unsupported (sv): passar för en eftertänksam kväll
  - unsupported (sv): fler utforskningar av unga liv

Full texts, members and the judge's comments are in the JSON report.

## Conclusion

First run of the suite (I27): the local writer `google/gemma-4-e4b` with `collection-intro.v1`, judge
`openai/gpt-6-luna`. Compare with the [DeepSeek run](2026-11-27_collections_deepseek-v4.1-flash.md) of the same day.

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
- **Texts**: valid in 15 of 15 runs, all in the right language, but 4 retries: 3 answers repeated themselves until the
  output limit (cut JSON, about 3700 characters of English intro), 1 grounding retry. English is fluent (5.0), Russian
  acceptable (3.9), Swedish weak (2.8: literal phrases, invented words such as "Resorterna"). Titles are generic
  ("Exploring the Fabric of Time Through Film"; "Introspective Dramas of Memory and Relationships" for "svenska dramer"
  does not say Swedish). 3.3 unsupported claims per run: mostly broad statements about all the movies ("these films
  showcase the depth of samurai life"), but also real errors (the Russian heist intro swaps who chases whom; a Swedish
  title the data does not contain). Texts take 23 s (p50) on the laptop.
- **Next**: draft with a stronger model when it matters (`Collections:ChatProfile`), see the DeepSeek run; a v2 prompt
  could ask for titles that name the theme plainly and forbid statements about "all these films"; repetition could be
  capped with a shorter `MaxOutputTokens` (the JSON needs about 1500).
