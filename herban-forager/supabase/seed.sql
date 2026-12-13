-- Optional sample seed data for Herban Forager (Portland neighborhood demo).
-- Skip this file if you want to start with a blank map for your own neighborhood!

insert into public.plants (
  plant_type, title, scientific_name, category, access_type, status,
  lat, lng, address_hint, description, harvest_tips,
  owner_name, owner_rule, season, verified_count, added_by
) values
(
  'Rosemary', 'Prostrate Rosemary Hedge', 'Salvia rosmarinus', 'herb', 'public_row', 'abundant',
  45.5168, -122.6392, 'SE Hawthorne & 26th Ave (North sidewalk strip)',
  'Large cascading rosemary spilling over the low brick curb along the public parking strip. Fragrant year-round and gets plenty of afternoon sun.',
  'Snip 4-6 inch green tips from the upper canopy using clean shears rather than breaking woody stems. Avoid the lowest curb edge.',
  '', '', 'Year-round', 24, 'Elena R.'
),
(
  'Rosemary', 'Tuscan Blue Rosemary Bush', 'Salvia rosmarinus ''Tuscan Blue''', 'herb', 'homeowner_shared', 'abundant',
  45.5142, -122.6318, 'SE Salmon & 33rd Ave (Front cedar planter)',
  'Upright rosemary thriving in our sunny front sidewalk box. We planted extra specifically for neighborhood cooks!',
  'Help yourself to a few sprigs anytime. There is a small jar of twine by the mailbox if you want to tie a bundle.',
  'Marcus & Priya T.', 'Open anytime — take up to 3-4 sprigs per visit', 'Year-round', 19, 'Marcus T.'
),
(
  'Rosemary', 'Corner Alley Rosemary', 'Salvia rosmarinus', 'herb', 'public_row', 'abundant',
  45.5194, -122.6295, 'NE Laurelhurst Park South Trail entrance',
  'Hardy established rosemary bush flanking the public footpath entrance near the bike rack. Very dense growth.',
  'Best harvested from the inner sunlit side away from foot traffic.',
  '', '', 'Year-round', 11, 'Sam K.'
),
(
  'Fig', 'Desert King Fig Tree', 'Ficus carica', 'fruit_tree', 'homeowner_shared', 'abundant',
  45.5181, -122.6415, 'SE Yamhill & 24th Ave (Overhanging wooden fence)',
  'Massive fig tree whose branches hang generously over the sidewalk. Produces sweet green-skinned figs with strawberry-pink centers.',
  'Gently test for softness at the neck—ripe figs droop slightly. Anything reachable from the sidewalk is fair game; please don''t climb the fence.',
  'Nadia V.', 'Sidewalk-reachable fruit is free to share; please leave unripe green figs', 'Late Summer – Early Fall', 38, 'Nadia V.'
),
(
  'Blackberry', 'Creekside Blackberry Bramble', 'Rubus ursinus / armeniacus', 'bush', 'public_row', 'abundant',
  45.5124, -122.6272, 'Alder Creek Greenway Trail (East bank)',
  'Sun-drenched wild berry patch along the public greenway path. Upper canes are untouched and super sweet.',
  'Wear long sleeves and bring a small container. Pick matte-black berries above waist height.',
  '', '', 'July – September', 31, 'Jules M.'
),
(
  'Mint', 'Curbside Spearmint Patch', 'Mentha spicata', 'herb', 'public_row', 'abundant',
  45.5159, -122.6345, 'SE 30th Ave & Taylor St (Tree well)',
  'Vigorous spearmint spreading in the sunny municipal tree well. Smells incredible when brushed past.',
  'Pinch stems just above a leaf pair to encourage bushier regrowth. Wash well before steeping in tea.',
  '', '', 'Spring – Late Fall', 15, 'Devon L.'
),
(
  'Meyer Lemon', 'Porchside Meyer Lemon', 'Citrus × meyeri', 'fruit_tree', 'homeowner_shared', 'moderate',
  45.5116, -122.6378, 'SE Division & 28th Ave (South-facing porch)',
  'Sheltered dwarf Meyer lemon tree fruiting heavily near our front steps. Thin-skinned, floral, and slightly sweeter than grocery lemons.',
  'Take 1 or 2 golden-yellow lemons when the basket sign is out on the gate.',
  'Grandpa Leo', 'Only pick when ''Share Basket'' tag is hanging on gate (9am–6pm)', 'Winter – Spring', 27, 'Leo H.'
),
(
  'Lavender', 'English Lavender Border', 'Lavandula angustifolia', 'flower', 'public_row', 'abundant',
  45.5202, -122.6368, 'SE Ankeny & 28th Pl (Median traffic circle)',
  'Municipal pollinator traffic circle planted with culinary English lavender. Pollinators love it—great for baking or sachets.',
  'Watch carefully for bees! Snip a small handful of flower spikes from different clumps so the circle stays lush.',
  '', '', 'June – August', 18, 'Chloe W.'
),
(
  'Bay Laurel', 'Street-Side Bay Laurel Tree', 'Laurus nobilis', 'herb', 'public_row', 'abundant',
  45.5131, -122.6435, 'SE Lincoln & 22nd Ave (Parking strip)',
  'Mature aromatic sweet bay tree in the public right-of-way. Much more flavorful than store-bought dried bay leaves.',
  'Pick mature dark-green leaves and air-dry them on a kitchen towel for a week before jarring.',
  '', '', 'Year-round', 22, 'Ari P.'
),
(
  'Plum', 'Mirabelle Golden Plum', 'Prunus domestica subsp. syriaca', 'fruit_tree', 'public_row', 'abundant',
  45.5177, -122.6258, 'SE Stark & 38th Ave (Greenway alley)',
  'Historic street tree dropping small, honey-sweet golden plums every August. Usually far more fruit than any one person can gather.',
  'Bring a paper bag—lightly shaking low branches drops perfectly ripe fruit.',
  '', '', 'Late July – August', 29, 'Tessa G.'
),
(
  'Thyme', 'Lemon Thyme Stone Wall', 'Thymus citriodorus', 'herb', 'homeowner_shared', 'abundant',
  45.5152, -122.6448, 'SE Main & 21st Ave (Low rock retaining wall)',
  'Bright citrus-scented thyme creeping across the top of our dry-stack stone wall right by the sidewalk.',
  'Use scissors to trim the blooming tips; avoid pulling up the woody runners.',
  'Hannah & Ben', 'Always welcome to snip a handful for dinner!', 'Spring – Fall', 13, 'Hannah S.'
),
(
  'Blueberry', 'Community Hedge Blueberries', 'Vaccinium corymbosum', 'bush', 'homeowner_shared', 'moderate',
  45.5198, -122.6429, 'SE Belmont & 23rd Ave (Sidewalk fence)',
  'Row of 5 highbush blueberries planted as an edible living fence along the public sidewalk.',
  'Wait until berries are deep dusty blue all the way around the stem before picking.',
  'Oak Street Co-op', 'Limit 1 small cup per person so kids walking by get some too', 'July – August', 21, 'Oak Co-op'
),
(
  'Fennel', 'Wild Sweet Fennel Stand', 'Foeniculum vulgare', 'herb', 'public_row', 'abundant',
  45.5105, -122.6312, 'Railroad Easement Path near SE 34th',
  'Tall feathery wild fennel with intense anise aroma. Fronds, yellow flowers, and green seeds are all culinary gold.',
  'Verify scent by rubbing a frond—true fennel smells unmistakably of licorice (never harvest look-alikes without scent check).',
  '', '', 'Spring – Autumn', 16, 'Mateo C.'
),
(
  'Nasturtium', 'Peppery Nasturtium Cascade', 'Tropaeolum majus', 'flower', 'homeowner_shared', 'abundant',
  45.5136, -122.6352, 'SE Madison & 29th Ave (Sidewalk arbor)',
  'Bright orange and crimson edible blossoms and lily-pad leaves spilling from raised sidewalk beds.',
  'Both flowers and young leaves have a spicy radish/watercress bite—amazing on salads and focaccia.',
  'Sora K.', 'Pick flowers freely; leave roots and main vines intact', 'Late Spring – Frost', 9, 'Sora K.'
),
(
  'Elderberry', 'Blue Elderberry Grove', 'Sambucus cerulea', 'bush', 'public_row', 'dormant',
  45.5210, -122.6255, 'Laurelhurst Park Northeast Meadow Edge',
  'Native blue elderberry shrubs along the public meadow border. White flower umbels in June, dusty blue berries in September.',
  'Always cook elderberries before eating (great for syrups and jams). Leave plenty for native songbirds.',
  '', '', 'June (flowers) / Sept (berries)', 14, 'Forestry Volunteer'
),
(
  'Sage', 'Velvet Culinary Sage', 'Salvia officinalis', 'herb', 'public_row', 'abundant',
  45.5162, -122.6285, 'SE Salmon & 36th Ave (Bioswale curb garden)',
  'Silvery-green garden sage thriving on the upper dry berm of the neighborhood bioswale.',
  'Harvest from the upper dry terrace only (not the storm basin bottom). Great fried in brown butter.',
  '', '', 'Spring – Winter', 12, 'Elena R.'
);
