// Trendy — seed external_events (PRD §3.2, §4.1). Curated Tier 1/2/3 events
// with dates rolling on a fixed year so the storefront always has a horizon.
// Idempotent on title.

migrate((app) => {
  const collection = app.findCollectionByNameOrId("external_events");
  const typeId = (name) => {
    const rec = app.findFirstRecordByFilter("event_types", "name = {:name}", { name });
    return rec.id;
  };

  const year = new Date().getFullYear();
  const events = [
    {
      title: "New Year's Day",
      description: "Global New Year celebration — resolutions, fresh starts, goal-setting gifting.",
      start: `${year}-01-01`,
      end: `${year}-01-01`,
      type: "holiday",
      tier: "Tier 2",
      tags: "Q1, resolutions, fresh-start",
    },
    {
      title: "Valentine's Day",
      description: "Gift-giving holiday for partners and friends — hearts, romance, self-love.",
      start: `${year}-02-14`,
      end: `${year}-02-14`,
      type: "holiday",
      tier: "Tier 1",
      tags: "Q1, gifting, romance",
    },
    {
      title: "International Women's Day",
      description:
        "Celebration of women's achievements — empowerment messaging, female-led products.",
      start: `${year}-03-08`,
      end: `${year}-03-08`,
      type: "cultural",
      tier: "Tier 2",
      tags: "Q1, empowerment, women",
    },
    {
      title: "Spring Equinox",
      description: "Seasonal reset — renewal, cleaning, outdoor prep in the northern hemisphere.",
      start: `${year}-03-20`,
      end: `${year}-03-20`,
      type: "seasonal",
      tier: "Tier 3",
      tags: "Q1, seasonal, renewal",
    },
    {
      title: "Easter",
      description: "Spring holiday — family gatherings, baskets, pastel palettes.",
      start: `${year}-04-06`,
      end: `${year}-04-06`,
      type: "holiday",
      tier: "Tier 2",
      tags: "Q2, family, pastel",
    },
    {
      title: "Earth Day",
      description: "Environmental awareness day — sustainability messaging, eco products.",
      start: `${year}-04-22`,
      end: `${year}-04-22`,
      type: "cultural",
      tier: "Tier 2",
      tags: "Q2, sustainability, eco",
    },
    {
      title: "Mother's Day",
      description: "Gifting holiday for mothers and maternal figures.",
      start: `${year}-05-11`,
      end: `${year}-05-11`,
      type: "holiday",
      tier: "Tier 1",
      tags: "Q2, gifting, family",
    },
    {
      title: "Summer Solstice",
      description: "Longest day of the year — summer kickoff, outdoor living, travel.",
      start: `${year}-06-21`,
      end: `${year}-06-21`,
      type: "seasonal",
      tier: "Tier 3",
      tags: "Q2, summer, outdoor",
    },
    {
      title: "Father's Day",
      description: "Gifting holiday for fathers and paternal figures.",
      start: `${year}-06-15`,
      end: `${year}-06-15`,
      type: "holiday",
      tier: "Tier 2",
      tags: "Q2, gifting, family",
    },
    {
      title: "Independence Day (US)",
      description: "US national holiday — red/white/blue, backyard BBQs, patriotic themes.",
      start: `${year}-07-04`,
      end: `${year}-07-04`,
      type: "holiday",
      tier: "Tier 2",
      tags: "Q3, US-only, patriotic",
    },
    {
      title: "Back to School",
      description: "Return-to-school season — organization, dorm decor, teacher gifts.",
      start: `${year}-08-01`,
      end: `${year}-09-01`,
      type: "seasonal",
      tier: "Tier 2",
      tags: "Q3, school, organization",
    },
    {
      title: "Halloween",
      description: "Spooky season — costumes, decor, candy bowls, pet costumes.",
      start: `${year}-10-31`,
      end: `${year}-10-31`,
      type: "holiday",
      tier: "Tier 1",
      tags: "Q4, costumes, decor",
    },
    {
      title: "Black Friday",
      description: "Biggest shopping day of the year — deals, bundles, impulse gifting.",
      start: `${year}-11-28`,
      end: `${year}-11-28`,
      type: "holiday",
      tier: "Tier 1",
      tags: "Q4, shopping, deals",
    },
    {
      title: "Cyber Monday",
      description: "Online shopping day — digital deals, tech, e-gift cards.",
      start: `${year}-12-01`,
      end: `${year}-12-01`,
      type: "holiday",
      tier: "Tier 1",
      tags: "Q4, shopping, online",
    },
    {
      title: "Christmas",
      description: "Peak gifting holiday — ornaments, sweaters, family traditions.",
      start: `${year}-12-25`,
      end: `${year}-12-25`,
      type: "holiday",
      tier: "Tier 1",
      tags: "Q4, gifting, family",
    },
  ];

  for (const ev of events) {
    let existing = null;
    try {
      existing = app.findFirstRecordByFilter("external_events", "title = {:title}", {
        title: ev.title,
      });
    } catch (_) {
      /* not found — create */
    }
    if (existing) continue;
    const record = new Record(collection, {
      title: ev.title,
      description: ev.description,
      start_date: ev.start,
      end_date: ev.end,
      type: typeId(ev.type),
      tier: ev.tier,
      tags: ev.tags,
    });
    app.save(record);
  }
});
