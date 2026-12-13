window.C13CaseDesk=[
  {
    "id": "desk-01",
    "topic": 0,
    "mission": "m0-0",
    "title": "The flood next door",
    "art": "property",
    "opening": "A burst pipe floods a bakery. Water also reaches the neighbouring bookshop.",
    "hook": "You have two demands and one incident. Sort the files before making a coverage promise.",
    "outcome": "Two separate insurance assessments are needed; negligence still has to be investigated.",
    "steps": [
      {
        "id": "desk-01-0",
        "kind": "pick",
        "label": "Two inventories",
        "clue": "The bakery's stock is soaked. The bookshop's books are soaked too.",
        "prompt": "Which file is first-party for the bakery?",
        "options": [
          "The bakery's own stock",
          "The bookshop's stock",
          "Both inventories"
        ],
        "correct": [
          0
        ],
        "explain": "Own insured property is a first-party exposure. The neighbour's demand is a possible third-party liability claim."
      },
      {
        "id": "desk-01-1",
        "kind": "multi",
        "label": "The neighbour's demand",
        "clue": "The bookshop says the bakery caused the leak.",
        "prompt": "Which TWO facts matter to the bakery's liability analysis?",
        "options": [
          "Who controlled and maintained the pipe",
          "Whether a fault caused the neighbour's damage",
          "The colour of the bakery sign",
          "The neighbour's preferred insurer"
        ],
        "correct": [
          0,
          1
        ],
        "explain": "Identify the relevant duty or obligation, conduct and causal harm. Location alone does not establish liability."
      },
      {
        "id": "desk-01-2",
        "kind": "pick",
        "label": "The lawsuit arrives",
        "clue": "A suit alleges potentially covered accidental property damage. The bakery disputes negligence. Assume its policy promises defence of potentially covered suits.",
        "prompt": "What do you investigate first?",
        "options": [
          "The potential duty to defend",
          "Final damages before considering defence",
          "An automatic payment of the neighbour's demand"
        ],
        "correct": [
          0
        ],
        "explain": "Defence may arise before the insured's legal liability and final indemnity are established."
      }
    ]
  },
  {
    "id": "desk-02",
    "topic": 0,
    "mission": "m0-1",
    "title": "The repair shop mix-up",
    "art": "contract",
    "opening": "A repair shop misses a promised deadline. Its courier also damages a stranger's bicycle.",
    "hook": "One file is about a promise. The other is about an independent duty.",
    "outcome": "The two claimants may rely on different legal obligations; the insurance response is separate.",
    "steps": [
      {
        "id": "desk-02-0",
        "kind": "pick",
        "label": "The missed deadline",
        "clue": "The client claims breach of the repair agreement.",
        "prompt": "What's the source of this claim?",
        "options": [
          "A contractual obligation",
          "A tort owed to every stranger",
          "A medical payments benefit"
        ],
        "correct": [
          0
        ],
        "explain": "A broken contractual promise is analyzed under the applicable contractual rules."
      },
      {
        "id": "desk-02-1",
        "kind": "pick",
        "label": "The damaged bicycle",
        "clue": "The cyclist has no contract with the repair shop.",
        "prompt": "Assume common law. What claim could arise?",
        "options": [
          "An independent tort claim",
          "Only a breach of the client's contract",
          "No claim without a signed agreement"
        ],
        "correct": [
          0
        ],
        "explain": "Tort liability may arise from a duty independent of contract."
      },
      {
        "id": "desk-02-2",
        "kind": "pick",
        "label": "The unexpected award",
        "clue": "A court awards treatment costs and separately imposes an exceptional punishment-oriented amount.",
        "prompt": "Which amount has a punitive purpose?",
        "options": [
          "The exceptional punishment-oriented award",
          "The treatment costs",
          "All damages whenever a contract exists"
        ],
        "correct": [
          0
        ],
        "explain": "Compensatory damages address recoverable loss. Punitive damages serve punishment and deterrence; actual coverage depends on the policy."
      }
    ]
  },
  {
    "id": "desk-03",
    "topic": 1,
    "mission": "m1-0",
    "title": "Five minutes on the floor",
    "art": "premises",
    "opening": "A customer slips at a supermarket entrance. The store says it checked the floor moments earlier.",
    "hook": "You're investigating whether the accident really proves negligence.",
    "outcome": "Duty, breach, causation and harm must be established rather than assumed from a fall.",
    "steps": [
      {
        "id": "desk-03-0",
        "kind": "pick",
        "label": "The inspection log",
        "clue": "10:00: inspected. 10:03: spill. 10:05: fall. No one reported the spill.",
        "prompt": "Does the accident alone prove breach?",
        "options": [
          "No — assess reasonable precautions",
          "Yes — a customer fell",
          "No — any written inspection plan is enough"
        ],
        "correct": [
          0
        ],
        "explain": "Duty and breach are distinct. Assess the adequacy and actual implementation of precautions in context."
      },
      {
        "id": "desk-03-1",
        "kind": "multi",
        "label": "The evidence board",
        "clue": "You need evidence about reasonable care before deciding breach.",
        "prompt": "Choose TWO useful clues.",
        "options": [
          "Inspection and cleaning records",
          "Earlier hazard reports and response times",
          "The visitor's preferred hospital",
          "The store's brand of liability insurer"
        ],
        "correct": [
          0,
          1
        ],
        "explain": "The records and warnings help assess what precautions were reasonable and whether they occurred."
      },
      {
        "id": "desk-03-2",
        "kind": "pick",
        "label": "A surprise video",
        "clue": "Video proves the visitor fell because a separate chair collapsed before they reached the spill.",
        "prompt": "Which link fails for the spill theory?",
        "options": [
          "Factual causation",
          "The possible duty of care",
          "The existence of bodily injury"
        ],
        "correct": [
          0
        ],
        "explain": "If the spill had been removed, this fall would still have happened. The asserted breach lacks the ordinary but-for link."
      }
    ]
  },
  {
    "id": "desk-04",
    "topic": 1,
    "mission": "m1-2",
    "title": "The report that travelled",
    "art": "document",
    "opening": "A valuation prepared for one lender is forwarded to an unrelated investor, who loses money.",
    "hook": "Trace the relationship before assuming everyone who reads a report is protected.",
    "outcome": "The scope of an undertaking matters to novel duty analysis; factual and legal causation are distinct.",
    "steps": [
      {
        "id": "desk-04-0",
        "kind": "pick",
        "label": "The intended reader",
        "clue": "The report explicitly limits its purpose to the named lender's transaction.",
        "prompt": "What issue must be examined for the unrelated reader?",
        "options": [
          "Proximity and scope of the undertaking",
          "The insurer's aggregate only",
          "Whether the report is printed on paper"
        ],
        "correct": [
          0
        ],
        "explain": "A duty to a third party for pure economic loss is not automatically established by foreseeable loss alone."
      },
      {
        "id": "desk-04-1",
        "kind": "pick",
        "label": "The counterfactual",
        "clue": "Evidence shows the investor would have made the same investment without the report.",
        "prompt": "Which element is undermined?",
        "options": [
          "Factual causation",
          "The applicable standard of care",
          "The lender's identity"
        ],
        "correct": [
          0
        ],
        "explain": "The ordinary but-for inquiry asks whether the loss would have occurred without the asserted breach."
      },
      {
        "id": "desk-04-2",
        "kind": "order",
        "label": "Reconstruct the reasoning",
        "clue": "Use the simple teaching sequence for this negligence investigation.",
        "prompt": "Put the four stages in order.",
        "options": [
          "Identify a duty and applicable standard",
          "Examine whether the standard was breached",
          "Test factual and legal causation",
          "Assess proven compensable loss"
        ],
        "correct": [
          0,
          1,
          2,
          3
        ],
        "explain": "This is a useful analytic sequence, not a claim that courts must always decide each issue in this exact order."
      }
    ]
  },
  {
    "id": "desk-05",
    "topic": 2,
    "mission": "m2-0",
    "title": "The warning sign shortcut",
    "art": "premises",
    "opening": "A customer notices a blocked wet aisle, takes a shortcut, and falls.",
    "hook": "Distinguish causal fault from a complete defence, then calculate the loss.",
    "outcome": "Initial claimant fault and later avoidable aggravation are different issues.",
    "steps": [
      {
        "id": "desk-05-0",
        "kind": "pick",
        "label": "The shortcut",
        "clue": "The store negligently leaves a hazard; the customer also acts unreasonably. Assume common-law proportionate fault rules.",
        "prompt": "Which defence best fits the customer's conduct?",
        "options": [
          "Contributory negligence",
          "Automatic voluntary assumption of legal risk",
          "Limitation period"
        ],
        "correct": [
          0
        ],
        "explain": "Causal claimant fault may reduce recovery. Knowing a physical risk does not alone establish acceptance of legal risk."
      },
      {
        "id": "desk-05-1",
        "kind": "pick",
        "label": "The treatment decision",
        "clue": "After the fall, the claimant unreasonably refuses available treatment that would prevent extra harm.",
        "prompt": "Which principle addresses the avoidable worsening?",
        "options": [
          "Mitigation",
          "Initial duty of care",
          "A complete release"
        ],
        "correct": [
          0
        ],
        "explain": "Mitigation concerns reasonably avoidable additional loss after the injury."
      },
      {
        "id": "desk-05-2",
        "kind": "pick",
        "label": "Calculate the award",
        "clue": "Assume $80,000 proven loss includes $10,000 avoidable aggravation. Remove that first; then reduce by 20% claimant fault.",
        "prompt": "Net recovery?",
        "options": [
          "$56,000",
          "$64,000",
          "$54,000"
        ],
        "correct": [
          0
        ],
        "explain": "Remove $10,000: $70,000. Then multiply by 80%: $56,000. The order is stipulated for this exercise."
      }
    ]
  },
  {
    "id": "desk-06",
    "topic": 2,
    "mission": "m2-3",
    "title": "The hidden machine defect",
    "art": "product",
    "opening": "A machine fails at a public venue. Its operator claims the accident could not reasonably have been prevented.",
    "hook": "Use the evidence to identify which negligence element is disputed.",
    "outcome": "Ordinary negligence requires reasonable care, not a guarantee against every accident.",
    "steps": [
      {
        "id": "desk-06-0",
        "kind": "pick",
        "label": "A maintenance record",
        "clue": "The latent flaw could not reasonably be discovered. Proper maintenance occurred. No special liability rule applies.",
        "prompt": "Which defence is most supported?",
        "options": [
          "No breach",
          "No duty can exist",
          "The victim automatically waived recovery"
        ],
        "correct": [
          0
        ],
        "explain": "Reasonable care may be established even when an accident occurs. That is not necessarily absence of duty."
      },
      {
        "id": "desk-06-1",
        "kind": "pick",
        "label": "A different cause",
        "clue": "A missing sign is blamed, but reliable footage proves the sign would have made no difference to the event.",
        "prompt": "Which defence addresses that allegation?",
        "options": [
          "No factual causation",
          "Failure to mitigate",
          "An expired limitation period"
        ],
        "correct": [
          0
        ],
        "explain": "An omission that made no difference to the harm fails the ordinary but-for test for that theory."
      },
      {
        "id": "desk-06-2",
        "kind": "multi",
        "label": "Before closing the file",
        "clue": "The defendant also relies on a signed release and an alleged expired limitation period.",
        "prompt": "Choose TWO items you must verify.",
        "options": [
          "The release's actual scope and validity",
          "The applicable time-limit and discovery rules",
          "Whether the insurer has a larger office",
          "The claimant's favourite store"
        ],
        "correct": [
          0,
          1
        ],
        "explain": "Release scope and the governing limitation rules are independent issues. Neither follows automatically from the accident."
      }
    ]
  },
  {
    "id": "desk-07",
    "topic": 3,
    "mission": "m3-0",
    "title": "The Quebec workshop",
    "art": "contract",
    "opening": "A Quebec repairer breaches its agreement with a client and injures a visitor who has no contract.",
    "hook": "Two legal regimes appear in one incident.",
    "outcome": "Identify the claimant's relationship and the basis of the obligation before selecting the Civil Code rule.",
    "steps": [
      {
        "id": "desk-07-0",
        "kind": "pick",
        "label": "The client's damaged machine",
        "clue": "The machine damage arises from breach of the repair agreement.",
        "prompt": "Which regime?",
        "options": [
          "Article 1458 — contractual",
          "Article 1457 at the client's unrestricted election",
          "Article 1466 — animals"
        ],
        "correct": [
          0
        ],
        "explain": "Article 1458 governs injury arising from contractual nonperformance between contracting parties."
      },
      {
        "id": "desk-07-1",
        "kind": "pick",
        "label": "The injured visitor",
        "clue": "The visitor has no agreement with the repairer and alleges personal fault.",
        "prompt": "Which general regime?",
        "options": [
          "Article 1457 — extra-contractual",
          "Article 1458 — contractual",
          "Article 1459 — parental responsibility"
        ],
        "correct": [
          0
        ],
        "explain": "The stranger's general fault claim is extra-contractual. The repairer's contract with someone else does not change that."
      },
      {
        "id": "desk-07-2",
        "kind": "multi",
        "label": "The proof file",
        "clue": "The visitor alleges fault under article 1457.",
        "prompt": "Which TWO elements must accompany the required fault?",
        "options": [
          "Injury",
          "A causal connection",
          "A criminal conviction",
          "A contract with the repairer"
        ],
        "correct": [
          0,
          1
        ],
        "explain": "The general framework requires fault, injury and causal connection. A contract or criminal conviction is not a required element."
      }
    ]
  },
  {
    "id": "desk-08",
    "topic": 3,
    "mission": "m3-2",
    "title": "The runaway delivery",
    "art": "product",
    "opening": "A delivery employee damages a customer's property. Later, a machine under a lessee's control moves autonomously and hurts a visitor in Quebec.",
    "hook": "The responsible person is not always the person who owns the object.",
    "outcome": "Articles 1463, 1465 and 1466 deal with distinct kinds of responsibility.",
    "steps": [
      {
        "id": "desk-08-0",
        "kind": "pick",
        "label": "Assigned work",
        "clue": "The employee's fault happened while carrying out assigned delivery duties.",
        "prompt": "Which article is especially relevant to the employer?",
        "options": [
          "1463 — principal's responsibility",
          "1459 — parental authority",
          "1466 — animal responsibility"
        ],
        "correct": [
          0
        ],
        "explain": "Article 1463 concerns responsibility for a servant's fault in performance of duties."
      },
      {
        "id": "desk-08-1",
        "kind": "pick",
        "label": "The leased machine",
        "clue": "The lessee controls and directs the machine; the lessor holds title.",
        "prompt": "What matters under article 1465?",
        "options": [
          "Actual custody and the autonomous act",
          "Title alone in every case",
          "Whether the lease is expensive"
        ],
        "correct": [
          0
        ],
        "explain": "Custody is not necessarily ownership. Consider the autonomous act, injury and absence-of-fault rebuttal."
      },
      {
        "id": "desk-08-2",
        "kind": "pick",
        "label": "The escaped dog",
        "clue": "A dog injures someone after escaping while in another person's care.",
        "prompt": "Which provision is specific to animals?",
        "options": [
          "Article 1466",
          "Article 1465 only",
          "Article 1458 only"
        ],
        "correct": [
          0
        ],
        "explain": "Article 1466 specifically addresses animal owners and users, including circumstances involving escape or custody elsewhere."
      }
    ]
  },
  {
    "id": "desk-09",
    "topic": 4,
    "mission": "m4-0",
    "title": "The storm warning",
    "art": "weather",
    "opening": "A Quebec business ignores reliable flood warnings. Water damages a neighbour's property.",
    "hook": "Separate superior force from ordinary failure to prevent a foreseeable loss.",
    "outcome": "A severe event does not automatically excuse fault.",
    "steps": [
      {
        "id": "desk-09-0",
        "kind": "multi",
        "label": "Check the defence",
        "clue": "The operator invokes superior force under article 1470.",
        "prompt": "Choose its TWO key characteristics.",
        "options": [
          "Unforeseeable",
          "Irresistible",
          "Expensive",
          "Uninsured"
        ],
        "correct": [
          0,
          1
        ],
        "explain": "Article 1470 requires unforeseeability and irresistibility, subject to its qualifications."
      },
      {
        "id": "desk-09-1",
        "kind": "pick",
        "label": "The warning email",
        "clue": "The business had useful advance warning and feasible protective measures.",
        "prompt": "What does that evidence do?",
        "options": [
          "Weakens the superior-force argument",
          "Conclusive proof of superior force",
          "Eliminates the need to examine causation"
        ],
        "correct": [
          0
        ],
        "explain": "Foreseeable and reasonably preventable consequences undermine the claimed defence; the remaining liability facts still matter."
      },
      {
        "id": "desk-09-2",
        "kind": "pick",
        "label": "The extra damage",
        "clue": "The neighbour could reasonably prevent later worsening but did not.",
        "prompt": "Which article directly addresses avoidable aggravation?",
        "options": [
          "1479",
          "1477",
          "1466"
        ],
        "correct": [
          0
        ],
        "explain": "Article 1479 concerns injury aggravation the victim could have avoided, distinct from original fault."
      }
    ]
  },
  {
    "id": "desk-10",
    "topic": 4,
    "mission": "m4-1",
    "title": "The obstacle course waiver",
    "art": "premises",
    "opening": "A Quebec participant signs a form accepting ordinary risks. A defective barrier causes injury.",
    "hook": "Find the difference between risk awareness, a prohibited waiver, and victim fault.",
    "outcome": "Articles 1474, 1477 and 1478 solve different problems.",
    "steps": [
      {
        "id": "desk-10-0",
        "kind": "pick",
        "label": "The form",
        "clue": "It purports to exclude all bodily injury liability caused by the operator's fault.",
        "prompt": "Article 1474: which result?",
        "options": [
          "The bodily injury limitation is prohibited",
          "Valid solely because it was signed",
          "Valid whenever the activity is dangerous"
        ],
        "correct": [
          0
        ],
        "explain": "Article 1474 prohibits excluding or limiting liability for bodily or moral injury."
      },
      {
        "id": "desk-10-1",
        "kind": "pick",
        "label": "Risk awareness",
        "clue": "The participant knew the normal physical risks.",
        "prompt": "Under article 1477, what does that alone establish?",
        "options": [
          "Not an automatic renunciation of recourse",
          "A complete liability defence",
          "A mandatory 50% reduction"
        ],
        "correct": [
          0
        ],
        "explain": "Risk assumption alone does not amount to surrendering recourse."
      },
      {
        "id": "desk-10-2",
        "kind": "pick",
        "label": "The allocation",
        "clue": "Assume proved injury is $60,000 and article 1478 apportionment assigns 25% fault to the victim and 75% to the defendant. No other adjustments.",
        "prompt": "Defendant's allocated amount?",
        "options": [
          "$45,000",
          "$15,000",
          "$60,000"
        ],
        "correct": [
          0
        ],
        "explain": "Apply the stipulated 75% defendant share to $60,000. Victim fault is distinct from an invalid waiver."
      }
    ]
  },
  {
    "id": "desk-11",
    "topic": 5,
    "mission": "m5-0",
    "title": "The courtroom switch",
    "art": "court",
    "opening": "You are assessing a civil lawsuit with conflicting accounts and several types of loss.",
    "hook": "Work out what is proved, which legal theory applies, and how damages are counted.",
    "outcome": "Civil proof and separate damages heads require their own analysis.",
    "steps": [
      {
        "id": "desk-11-0",
        "kind": "pick",
        "label": "Two equal stories",
        "clue": "The claimant bears the burden on an essential fact. The evidence is exactly equally probable.",
        "prompt": "Is that fact proved?",
        "options": [
          "No — more likely than not is needed",
          "Yes — equal probability is enough",
          "Only if the insurer admits coverage"
        ],
        "correct": [
          0
        ],
        "explain": "The ordinary civil standard is balance of probabilities; equally probable evidence does not establish the burdened fact."
      },
      {
        "id": "desk-11-1",
        "kind": "multi",
        "label": "The employer's role",
        "clue": "An employee's tort during work and the company's separate training failure cause injury.",
        "prompt": "Select TWO potential liability bases.",
        "options": [
          "Vicarious liability",
          "Direct liability",
          "First-party stock insurance",
          "The claimant's premium audit"
        ],
        "correct": [
          0,
          1
        ],
        "explain": "Direct liability is based on the organization's own fault; vicarious liability can arise from another's tort. No duplicate damages."
      },
      {
        "id": "desk-11-2",
        "kind": "pick",
        "label": "The duplicate invoice",
        "clue": "The court accepts $12,000 treatment and $8,000 repair. A second $3,000 invoice is already included in that repair amount.",
        "prompt": "Proved distinct compensatory amount?",
        "options": [
          "$20,000",
          "$23,000",
          "$17,000"
        ],
        "correct": [
          0
        ],
        "explain": "Add the two accepted distinct losses. Do not count the included invoice again."
      }
    ]
  },
  {
    "id": "desk-12",
    "topic": 5,
    "mission": "m5-2",
    "title": "Follow the settlement money",
    "art": "court",
    "opening": "Two contractors are legally responsible for one loss. One pays the entire judgment.",
    "hook": "Separate the claimant's right to collect from the parties' internal allocation.",
    "outcome": "Contribution and subrogation are not extra compensation for the claimant.",
    "steps": [
      {
        "id": "desk-12-0",
        "kind": "pick",
        "label": "The full payment",
        "clue": "Assume a $100,000 net judgment; joint and several liability permits collection of all of it from A. B's internal share is 40%. A pays all.",
        "prompt": "A's potential contribution from B?",
        "options": [
          "$40,000",
          "$60,000",
          "$100,000"
        ],
        "correct": [
          0
        ],
        "explain": "B's internal share is 40% of $100,000, even though the claimant could collect the whole judgment from A."
      },
      {
        "id": "desk-12-1",
        "kind": "pick",
        "label": "The insurer pays first",
        "clue": "A property insurer pays an insured loss and pursues the responsible party through its insured's rights.",
        "prompt": "Name that recovery right.",
        "options": [
          "Subrogation",
          "Contribution between liable defendants",
          "Punitive damages"
        ],
        "correct": [
          0
        ],
        "explain": "Subrogation ordinarily derives from the insured's rights after indemnification, subject to the governing law."
      },
      {
        "id": "desk-12-2",
        "kind": "pick",
        "label": "One injury, two recovery routes",
        "clue": "Assume $100,000 loss, insurer payment $80,000, insured's retained claim $20,000. The responsible party can pay all.",
        "prompt": "Maximum total compensatory recovery from that party under these stipulated rights?",
        "options": [
          "$100,000",
          "$180,000",
          "$80,000"
        ],
        "correct": [
          0
        ],
        "explain": "The derivative and retained claims address the same $100,000 loss without duplicate recovery."
      }
    ]
  },
  {
    "id": "desk-13",
    "topic": 6,
    "mission": "m6-0",
    "title": "The faulty chair batch",
    "art": "product",
    "opening": "A folding chair collapses. You receive a blueprint, factory records and a warning label.",
    "hook": "Decide which failure happened, then prevent the next accident.",
    "outcome": "Design, manufacture and warnings are separate pathways to product defects.",
    "steps": [
      {
        "id": "desk-13-0",
        "kind": "pick",
        "label": "Blueprint vs factory",
        "clue": "The intended design is safe. One production batch lacks a required fastener.",
        "prompt": "Most direct defect type?",
        "options": [
          "Manufacturing defect",
          "Design defect",
          "Failure to warn"
        ],
        "correct": [
          0
        ],
        "explain": "The affected units depart from the intended specification. A repeated batch deviation is still manufacturing-related."
      },
      {
        "id": "desk-13-1",
        "kind": "pick",
        "label": "A second problem",
        "clue": "All units of another model tip over because the planned base is inherently unstable.",
        "prompt": "Most direct defect type?",
        "options": [
          "Design defect",
          "An isolated manufacturing defect",
          "An insurance deductible"
        ],
        "correct": [
          0
        ],
        "explain": "The problem is in the intended design, not a departure from it."
      },
      {
        "id": "desk-13-2",
        "kind": "multi",
        "label": "Recall command desk",
        "clue": "Several credible complaints point to one dangerous production batch.",
        "prompt": "Which TWO controls help prevent more injury?",
        "options": [
          "Trace affected lot numbers",
          "Isolate affected goods and assess corrective duties",
          "Wait for a negligence judgment before investigating",
          "Increase the liability limit and keep selling unchanged"
        ],
        "correct": [
          0,
          1
        ],
        "explain": "Traceability and targeted corrective action reduce exposure. Insurance limits do not make products safer."
      }
    ]
  },
  {
    "id": "desk-14",
    "topic": 6,
    "mission": "m6-3",
    "title": "The dishwasher aftermath",
    "art": "property",
    "opening": "A completed dishwasher installation fails and damages a customer's kitchen.",
    "hook": "Sort the broken product from the damage it caused.",
    "outcome": "Correcting defective work or goods can be different from resulting damage under actual policy terms.",
    "steps": [
      {
        "id": "desk-14-0",
        "kind": "pick",
        "label": "The timeline",
        "clue": "Installation finished last month; the loss occurs after completion.",
        "prompt": "Which hazard is especially relevant under a form defining completed operations accordingly?",
        "options": [
          "Completed operations",
          "Only ongoing operations",
          "Only medical payments"
        ],
        "correct": [
          0
        ],
        "explain": "The stipulated completion timing is relevant to the completed-operations hazard."
      },
      {
        "id": "desk-14-1",
        "kind": "pick",
        "label": "The coverage clause",
        "clue": "A hypothetical form excludes replacing the insured's faulty dishwasher but covers qualifying resulting cabinet damage.",
        "prompt": "Which amount is potentially covered?",
        "options": [
          "Resulting cabinet damage",
          "Replacement of the faulty dishwasher alone",
          "Neither, solely because a defect exists"
        ],
        "correct": [
          0
        ],
        "explain": "Apply the stated exclusion only to its actual scope; other terms still matter."
      },
      {
        "id": "desk-14-2",
        "kind": "pick",
        "label": "The arithmetic",
        "clue": "Cabinet damage $22,000; dishwasher replacement $3,000 excluded; one $2,000 deductible applies to covered damage. Sufficient limits.",
        "prompt": "Insurer's payment?",
        "options": [
          "$20,000",
          "$23,000",
          "$25,000"
        ],
        "correct": [
          0
        ],
        "explain": "Exclude the $3,000 product replacement; subtract $2,000 from $22,000 in covered cabinet damage."
      }
    ]
  },
  {
    "id": "desk-15",
    "topic": 7,
    "mission": "m7-0",
    "title": "Three doors at the claims desk",
    "art": "policy",
    "opening": "A visitor is hurt, a competitor alleges defamation, and a tenant damages rented space.",
    "hook": "Choose the initial coverage grant instead of trying to force every claim into one bucket.",
    "outcome": "CGL has distinct grants; a correct label starts analysis rather than guaranteeing coverage.",
    "steps": [
      {
        "id": "desk-15-0",
        "kind": "pick",
        "label": "The ad campaign",
        "clue": "The pleaded defamation is a stipulated covered type of publication offence.",
        "prompt": "Which grant is most directly relevant?",
        "options": [
          "Personal and advertising injury",
          "Bodily injury solely because a reputation was harmed",
          "Tenants' legal liability"
        ],
        "correct": [
          0
        ],
        "explain": "Offence-based coverage has its own defined scope and exclusions."
      },
      {
        "id": "desk-15-1",
        "kind": "pick",
        "label": "The clinic receipt",
        "clue": "A visitor has qualifying immediate treatment costs and no negligence finding. A hypothetical form pays eligible expenses without proof of fault.",
        "prompt": "Which grant is relevant?",
        "options": [
          "Medical payments",
          "A guaranteed final bodily injury indemnity",
          "Product recall coverage"
        ],
        "correct": [
          0
        ],
        "explain": "Medical payments can respond to defined costs without proving negligence, subject to limits and terms."
      },
      {
        "id": "desk-15-2",
        "kind": "pick",
        "label": "The rented premises",
        "clue": "A tenant is legally liable for qualifying damage to rented space; a dedicated grant addresses this.",
        "prompt": "Which grant is most directly relevant?",
        "options": [
          "Tenants' legal liability",
          "Personal and advertising injury",
          "Professional liability only"
        ],
        "correct": [
          0
        ],
        "explain": "Rented-premises liability can be specifically insured; examine actual definitions and exclusions."
      }
    ]
  },
  {
    "id": "desk-16",
    "topic": 7,
    "mission": "m7-3",
    "title": "The policy vault",
    "art": "policy",
    "opening": "You have a hypothetical policy with multiple limits and a subcontractor exception.",
    "hook": "Read the policy in order, then solve the money puzzle.",
    "outcome": "A coverage exception is not a new grant, and shared limits do not multiply.",
    "steps": [
      {
        "id": "desk-16-0",
        "kind": "order",
        "label": "The wording trail",
        "clue": "A claim appears to meet the insuring agreement.",
        "prompt": "Order this useful policy-reading sequence.",
        "options": [
          "Check the initial grant and definitions",
          "Check relevant exclusions",
          "Check exceptions to those exclusions",
          "Apply remaining terms and limits"
        ],
        "correct": [
          0,
          1,
          2,
          3
        ],
        "explain": "An exception limits an exclusion; other exclusions and conditions still apply. This is a practical reading order."
      },
      {
        "id": "desk-16-1",
        "kind": "pick",
        "label": "The second exclusion",
        "clue": "A subcontractor exception removes the own-work exclusion, but a separate pollution exclusion clearly applies without exception.",
        "prompt": "Result under this stipulated wording?",
        "options": [
          "The pollution exclusion still applies",
          "The subcontractor exception cancels all exclusions",
          "The initial grant overrides the pollution exclusion"
        ],
        "correct": [
          0
        ],
        "explain": "An exception to one exclusion does not remove an independent applicable exclusion."
      },
      {
        "id": "desk-16-2",
        "kind": "pick",
        "label": "The limit stack",
        "clue": "Covered damages $200,000; deductible $10,000 before limits; occurrence $250,000; aggregate remaining $140,000; separate defence $20,000 outside limits.",
        "prompt": "Total insurer payment?",
        "options": [
          "$160,000",
          "$140,000",
          "$210,000"
        ],
        "correct": [
          0
        ],
        "explain": "After deductible, $190,000. The smaller remaining cap is $140,000. Add $20,000 defence = $160,000."
      }
    ]
  },
  {
    "id": "desk-17",
    "topic": 8,
    "mission": "m8-0",
    "title": "The certificate that lied",
    "art": "document",
    "opening": "A landlord presents a certificate promising coverage. The actual endorsement has narrower terms.",
    "hook": "Check insured identity and operative wording before the dollar amount.",
    "outcome": "A certificate generally evidences coverage; it does not independently rewrite a policy.",
    "steps": [
      {
        "id": "desk-17-0",
        "kind": "pick",
        "label": "The named entity",
        "clue": "Declarations name North Repairs Ltd. A distinct partnership with a similar name wants defence.",
        "prompt": "What comes first?",
        "options": [
          "Whether the partnership qualifies as an insured",
          "Whether its claim is under the limit",
          "Whether it pays tax in Canada"
        ],
        "correct": [
          0
        ],
        "explain": "Insured status depends on the actual policy definitions and endorsements."
      },
      {
        "id": "desk-17-1",
        "kind": "pick",
        "label": "The landlord endorsement",
        "clue": "The landlord is additional insured only for tenant operations. A suit concerns unrelated landlord-only conduct.",
        "prompt": "What needs assessment?",
        "options": [
          "Whether the claim fits the limited grant",
          "Automatic blanket coverage",
          "Whether the landlord has a certificate in colour"
        ],
        "correct": [
          0
        ],
        "explain": "Additional insured scope can be limited; being listed is not universal protection."
      },
      {
        "id": "desk-17-2",
        "kind": "pick",
        "label": "Conflicting limits",
        "clue": "Certificate says $2 million; actual policy says $1 million, with no amendment or separate legal obligation from the certificate.",
        "prompt": "Which limit controls?",
        "options": [
          "$1 million in the policy",
          "$2 million in the certificate",
          "$3 million by stacking both documents"
        ],
        "correct": [
          0
        ],
        "explain": "The actual policy and operative endorsements control under the stated assumptions."
      }
    ]
  },
  {
    "id": "desk-18",
    "topic": 8,
    "mission": "m8-3",
    "title": "Two injuries, one workplace",
    "art": "premises",
    "opening": "A worker and an unrelated visitor are injured in the same workplace incident.",
    "hook": "Follow the correct legal route for each person.",
    "outcome": "Workers' compensation, employers' liability and employment practices are distinct.",
    "steps": [
      {
        "id": "desk-18-0",
        "kind": "pick",
        "label": "The worker",
        "clue": "Assume the statute provides exclusive benefits and bars the worker's tort action against the employer.",
        "prompt": "Which route governs the worker's injury?",
        "options": [
          "The stipulated compensation regime",
          "Ordinary public liability automatically",
          "Employment practices insurance automatically"
        ],
        "correct": [
          0
        ],
        "explain": "The assumed statutory exclusive remedy must be respected."
      },
      {
        "id": "desk-18-1",
        "kind": "pick",
        "label": "The visitor",
        "clue": "The unrelated visitor alleges negligent maintenance. The CGL excludes employee injuries but covers qualifying visitor liability.",
        "prompt": "Initial analysis?",
        "options": [
          "Assess the visitor's liability claim under CGL terms",
          "Exclude solely because a worker was also hurt",
          "Send every visitor to workers' compensation"
        ],
        "correct": [
          0
        ],
        "explain": "The claimant's status and the actual scope of the exclusion matter."
      },
      {
        "id": "desk-18-2",
        "kind": "pick",
        "label": "A different file",
        "clue": "A former employee alleges wrongful dismissal without bodily injury.",
        "prompt": "Which distinct exposure should be reviewed?",
        "options": [
          "Employment practices liability",
          "Workers' compensation automatically",
          "Tenants' legal liability"
        ],
        "correct": [
          0
        ],
        "explain": "Employment-related practices are distinct from statutory injury benefits and typical public liability."
      }
    ]
  },
  {
    "id": "desk-19",
    "topic": 9,
    "mission": "m9-0",
    "title": "The confidential email",
    "art": "digital",
    "opening": "A staff member sends confidential client records to the wrong recipient.",
    "hook": "Contain the incident, preserve evidence, and avoid premature coverage promises.",
    "outcome": "Cyber and privacy exposure may exist without physical property damage.",
    "steps": [
      {
        "id": "desk-19-0",
        "kind": "multi",
        "label": "First response",
        "clue": "The disclosure is suspected but its full scope is unknown.",
        "prompt": "Choose TWO useful immediate actions.",
        "options": [
          "Contain and document the incident",
          "Preserve evidence and assess reporting duties",
          "Delete relevant logs before investigation",
          "Promise full insurance coverage now"
        ],
        "correct": [
          0,
          1
        ],
        "explain": "Containment and evidence support investigation. Legal and policy notice requirements must be assessed before promising coverage."
      },
      {
        "id": "desk-19-1",
        "kind": "pick",
        "label": "No broken objects",
        "clue": "A manager says there is no legal exposure because nothing physical was damaged.",
        "prompt": "What is most accurate?",
        "options": [
          "Privacy liability may arise without physical damage",
          "No physical damage means no possible claim",
          "Every privacy incident is automatically CGL-covered"
        ],
        "correct": [
          0
        ],
        "explain": "Privacy and cyber exposure can involve non-physical harm. Actual legal and insurance terms govern."
      },
      {
        "id": "desk-19-2",
        "kind": "pick",
        "label": "The policy check",
        "clue": "The company's CGL was designed for premises liability. The data disclosure causes a distinct privacy claim.",
        "prompt": "Which next step is most defensible?",
        "options": [
          "Review actual CGL and specialized cyber/privacy wording",
          "Assume the CGL covers every commercial activity",
          "Treat the claim as medical payments"
        ],
        "correct": [
          0
        ],
        "explain": "Different grants and exclusions address different loss types; do not infer coverage from the business name."
      }
    ]
  },
  {
    "id": "desk-20",
    "topic": 9,
    "mission": "m9-1",
    "title": "The automated advice machine",
    "art": "digital",
    "opening": "A company launches an automated recommendation service using a vendor's software.",
    "hook": "Investigate what changed, who owes a duty, and whether insurance follows the new risk.",
    "outcome": "Automation changes the exposure, not the need to establish legal responsibility.",
    "steps": [
      {
        "id": "desk-20-0",
        "kind": "pick",
        "label": "The vendor contract",
        "clue": "The firm relies on the vendor's limited indemnity despite incomplete validation.",
        "prompt": "What must still be assessed?",
        "options": [
          "The firm's own oversight, duties and actual indemnity scope",
          "Only the software vendor's insurance limit",
          "No legal duties because a machine made the decision"
        ],
        "correct": [
          0
        ],
        "explain": "A vendor contract may allocate risk but does not automatically remove direct duties."
      },
      {
        "id": "desk-20-1",
        "kind": "pick",
        "label": "The date mismatch",
        "clue": "A claimed financial loss predates the software's deployment.",
        "prompt": "Which issue is undermined?",
        "options": [
          "Causation by this software",
          "The possible existence of a duty",
          "The fact that some outputs were wrong later"
        ],
        "correct": [
          0
        ],
        "explain": "A later system failure cannot establish factual causation of an earlier unrelated loss."
      },
      {
        "id": "desk-20-2",
        "kind": "pick",
        "label": "The new exposure",
        "clue": "Another claimant alleges pure financial loss from incorrect professional advice generated by the service.",
        "prompt": "What insurance should be considered alongside actual CGL wording?",
        "options": [
          "Professional liability",
          "Medical payments solely because a customer suffered loss",
          "Tenants' legal liability solely because the office is rented"
        ],
        "correct": [
          0
        ],
        "explain": "Advice-related economic loss can create professional liability exposure. Coverage requires actual contract analysis."
      }
    ]
  }
];
