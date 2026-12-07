# Bets

A bet is the smallest playable change that tests one guess about fun. Each has a file here,
`NNN-short-name.md`, about a page long. [PLAN.md](../PLAN.md) lists the active ones (at most
three) and every closed one with its verdict.

## Lifecycle

1. **Idea.** Phil says "what if…". It goes in [IDEAS.md](../IDEAS.md) (unranked, with prior art
   and fit). When Phil promotes it, it moves to PLAN.md's *Next up*, or straight to a bet.
2. **Open.** The thread copies the template below, fills in the hypothesis, the smallest
   playable build and two or three fun-test questions, and adds a line to *Active* in PLAN.md.
3. **Build.** In its stream's files. The PR links the bet. If the bet may be thrown away, build
   it behind a flag or on its own page so a Kill is cheap.
4. **Play.** Phil gets a link and the fun-test questions. His answers go in *Results*, first;
   bot numbers are optional and come second.
5. **Verdict** (Phil's call): **Keep** (fold it in, update DESIGN.md), **Reshape** (open a
   follow-up bet that links this one) or **Kill** (remove it or leave it off, and write what we
   learned). A change of direction also gets a [DECISIONS.md](../DECISIONS.md) entry.
6. **Close.** The PLAN.md line moves to *Done* with the verdict.

## House rules

- Doc edits ride in the same PR as the code they describe.
- Any stream edits its own bet file and its own lines in PLAN.md and DECISIONS.md. Restructuring
  these files is the Other stream's job. PLAN.md conflicts: keep both lines.
- A bet built for a week with no verdict gets asked about: keep, reshape or kill?
- Pivots are cheap: a DECISIONS.md entry, Kill the affected bets, archive any doc it overtakes.
- References in [docs/reference/](../../../docs/reference/) are Phil's; propose changes, never
  rewrite them.

## Switching modes

Exploring (now): bets on the core loop, big pivots welcome. When several Keeps in a row refine
rather than change the core loop, Phil calls the switch (a DECISIONS.md entry) to **polish**:
PLAN.md's *Active bets* becomes Now / Next / Later, small polish needs only a PLAN.md line,
CHANGELOG.md starts, and fun tests become checks that must keep passing. Bet files stay for
anything that risks the feel of the game. Re-run [CHECKUP.md](../CHECKUP.md) at the switch.

## Template

```markdown
# NNN Short name
Status: Open · Stream: UI / mechanics / other · Opened YYYY-MM-DD
Draws on: (a principle from docs/reference, if any)

## Hypothesis
(What we think will be more fun, and why.)

## Built
(PRs, and a link to play it.)

## Fun test
- (Two or three questions Phil answers after about ten minutes of play.)

## Results
(Phil's notes first, then any numbers.)

## Verdict
(Keep / Reshape / Kill, and what we learned.)
```
