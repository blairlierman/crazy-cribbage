# crazy-cribbage

Cribbage Roguelike

## Rewards

At the start of a run and halfway through each round, choose a card and an
improvement that stays with that card for the run. Improved cards can benefit
either side that plays or scores them. Show-scoring bonuses for the newer card
improvements require the improved card to be in the hand or crib, not just the
starter. Crazy Eight can be played as 1 or 8 during pegging.

After winning a round, choose an ability for the rest of the run. In Classic,
abilities benefit the player, not the AI; in Twin Hands, they benefit both
controlled hands. Wheel of Fortune spins once per deal, displaying a scoring
effect for that hand.
The wheel opens after the board preview, spins to the chosen effect, and waits
for Continue before play. The active effect remains beside its ability icon in
the score banner.

## Pull request previews

PR checks run independently of the preview deployment, using the base branch's
workflow with a read-only token, no secrets and no shared dependency cache.

Before enabling the preview workflow, configure the `preview` environment under
**Settings > Environments** with required maintainer reviewers. The deployment
fails closed if no reviewers are configured. Review the PR code before approving:
the deployment builds the PR with write access to this repository. An approved
deployment updates a comment on the PR with its preview link.
