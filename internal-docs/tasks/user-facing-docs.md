# User-facing documentation improvements

<!-- Track questions raised by first-time readers. Update when new gaps emerge or a documented answer has been verified. -->

A first-time reader could follow the configuration walkthrough but had four
questions. Verify each answer before updating the linked guides.

- [ ] **What happens to active processes when Avalon stops?** Verify what
  happens on Ctrl+C, including any limits on stopping elevated processes.
  Explain in the [configuration reference](../../docs/configuration-reference.md)
  when users need to stop commands themselves and when run history is lost.
  Distinguish stopping Avalon from closing the browser or reloading.
- [ ] **How do I switch from the quickstart to the tutorial?** Check whether
  the two instances can run concurrently. At the start of the
  [tutorial](../../docs/tutorial.md), explain what to do with the quickstart instance
  and which printed URL opens the tutorial configuration. Both examples use
  a project named `demo` and a similar greeting.
- [ ] **Will Avalon run on my system?** In the [installation instructions](../../README.md#install),
  document verified platform support for ordinary use separately from desktop
  requirements for privileged commands. Include a tested `ps` command and
  explain how to recognize support for `pgid`, `sid` and `stat`.
- [ ] **Why does the first example have three names?** In step 1 of the
  [tutorial](../../docs/tutorial.md), identify `demo` as the project directory and ID,
  `tools` as the file ID used by references, and `Development` as the visible
  layout title.
