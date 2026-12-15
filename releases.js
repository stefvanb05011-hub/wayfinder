/* Wayfinder release notes, newest first. Shown in Settings → What's new.
   Each item: [what changed, where it is]. "Where" is one of:
   mode:<id> (a mode card on the home screen), home:daily, tour, passport,
   profile:collection, profile:ach, settings:<news|countries|styles|backup|install>, or null. */
window.GEO_RELEASES = [
  { v: '3.7.0', date: '2026-12-15', title: 'Expert mode, smoother & tidier', items: [
    ['New Expert difficulty: type the answers yourself, get 6 choices where typing doesn’t fit, no hints — and earn 1.5× points and XP.', null],
    ['Lives: play with 3 lives or Sudden death, where one mistake ends the round. Find it under Quiz settings.', null],
    ['A loading screen with a spinning globe and a geography fact, smoother screen changes, points that fly up when you score and a counter that rolls up.', null],
    ['Better sounds: warmer tones, a level-up fanfare, an unlock sparkle, page turns in your passport and soft button clicks. Pick the volume — or switch button sounds off — in Settings.', null],
    ['Home screen: a “Jump back in” row with the modes you played last, sort by A–Z or most played, a compact view, and tap a group’s title to fold it away.', null],
    ['Four new achievements for Expert and Sudden death.', null]
  ] },
  { v: '3.6.0', date: '2026-12-14', title: 'Decorate your room & a real passport', items: [
    ['Decorate your Explorer’s Room: pick wallpaper, a rug, a lamp, a plant, a pet and extras like a wall map or string lights. New pieces unlock as you level up, collect stamps and earn achievements.', 'mode:room'],
    ['Your pet joins in: the parrot squawks when you level up.', 'mode:room'],
    ['Your passport is now a real book: a cover, a holder page with your details, and pages you can flip through, with every stamp dated on the day you earned it. New stamps get inked in the first time you see them.', 'mode:passport'],
    ['The old grid of all countries is still there under “All countries”.', 'mode:passport']
  ] },
  { v: '3.5.0', date: '2026-12-14', title: 'Themes & seasons', items: [
    ['Whole-game themes: Vintage atlas, Deep ocean, Pastel and Neon night — each with a light and a dark version. They unlock as you level up.', 'settings:look'],
    ['Seasons: snow is falling on the home screen and in your room this winter — with blossom in spring, summer sparkles and autumn leaves to come. You can preview other seasons or turn it off.', 'settings:look'],
    ['The globe gets a snowy north in winter, and the view from your room’s window changes with the season.', 'mode:room']
  ] },
  { v: '3.4.0', date: '2026-12-14', title: 'A living globe & your own room', items: [
    ['A living globe on the home screen: it spins slowly, colours in the countries you’ve mastered or are learning, and shows the real day and night. Drag it to turn it and tap a country to see its name.', 'home:foryou'],
    ['Explorer’s Room: your own illustrated room that fills up as you play — framed flags, festival stamps, dishes, symbols, ships in bottles, travel stickers and more. Tap anything to see what it is.', 'mode:room'],
    ['The room’s window follows your real time of day.', 'mode:room']
  ] },
  { v: '3.3.1', date: '2026-12-11', title: 'Easier way home', items: [
    ['A clear “← Home” button at the top of every screen.', null],
    ['Going home now brings you back to the mode you came from — highlighted for a moment — instead of the top of the page.', null]
  ] },
  { v: '3.3.0', date: '2026-12-10', title: 'Country of the Day', items: [
    ['Country of the Day: a new country every day, with its key facts, map, food, festivals, symbols and history — then a five-question memory quiz.', 'mode:cotd'],
    ['Do it every day to build a streak, and tap any day in the calendar to look back at that day’s country.', 'mode:cotd'],
    ['Your world now counts the countries you’ve visited, plus two new achievements: Daily explorer and Globe-trotting calendar.', 'home:foryou']
  ] },
  { v: '3.2.0', date: '2026-12-10', title: 'Pack your bags', items: [
    ['Ready to Travel: pack your bag for three trips — which side of the road, which plug, the phone code, the web address and how to say hello. Pack perfectly to earn travel stickers.', 'mode:ready'],
    ['Time Machine has a new era, Moving capitals: from Rio to Brasília and Istanbul to Ankara, and why countries move their capital.', 'mode:timemachine'],
    ['Your world now counts your travel stickers too, and there’s a new achievement: Seasoned traveller.', 'home:foryou']
  ] },
  { v: '3.1.0', date: '2026-12-10', title: 'National Symbols', items: [
    ['National Symbols: 71 national animals, birds, plants and emblems — from the bald eagle and the kiwi to Scotland’s unicorn. Match them to their countries and collect them in your album.', 'mode:symbols'],
    ['Some symbols are on the flag: pick the right flag from four that all show something.', 'mode:symbols'],
    ['Your world now also tracks your symbol album, and there are two new achievements: Symbol hunter and Keeper of symbols.', 'home:foryou']
  ] },
  { v: '3.0.0', date: '2026-12-09', title: 'Wayfinder 3: a new home', items: [
    ['A brand-new home screen: compact mode cards, clearer sections and a much shorter page — especially on your phone.', 'home:foryou'],
    ['Search all modes at once — press / on your keyboard to jump straight to the search box.', 'home:foryou'],
    ['Star your favourite modes to pin them to the top, or filter to the modes you haven’t tried yet.', 'home:foryou'],
    ['Your world: one overview of everything you’ve collected — countries mastered, stamps, stars, dishes, festivals, voyages and cards — with an overall “world explorer” score.', 'home:foryou'],
    ['Quiz settings (region, questions, difficulty, timer) now fold into one line until you need them.', 'home:foryou']
  ] },
  { v: '2.13.0', date: '2026-12-09', title: 'Festivals & records', items: [
    ['Festivals of the World: travel through a year of celebrations, from Chinese New Year to Hogmanay, and collect a stamp for every festival you get right.', 'mode:festivals'],
    ['Record Breakers: find the highest, deepest, driest and tallest places on Earth on the map — and learn what comes second.', 'mode:records'],
    ['Three new achievements: Party traveller, Festival legend and Record breaker.', 'profile:ach']
  ] },
  { v: '2.12.0', date: '2026-12-07', title: 'Weather & food', items: [
    ['Climate Detective: read a city’s climate chart — temperature and rain month by month — and work out where in the world it is. Learn what deserts, monsoons and the southern hemisphere look like.', 'mode:climate'],
    ['World Kitchen: run a restaurant for the whole world. Serve the right dishes before customers lose patience, earn tips and fill your cookbook with 75 dishes.', 'mode:kitchen'],
    ['Three new achievements: Weather expert, Head chef and Master chef.', 'profile:ach'],
    ['The year bar in Time Machine and the other new modes is easier to read in dark mode.', null]
  ] },
  { v: '2.11.0', date: '2026-12-07', title: 'Explorers & time zones', items: [
    ['Explorer Voyages: follow Magellan, Marco Polo, Zheng He, Ibn Battuta, Captain Cook, Columbus and Amundsen stop by stop — click where they went next and learn what happened there.', 'mode:voyages'],
    ['Around the Clock: time zones with real, live times. Work out what time it is in Tokyo, read the day-and-night map and find where the sun is rising right now.', 'mode:clock'],
    ['Three new achievements: Seven seas, Navigator and World clock.', 'profile:ach']
  ] },
  { v: '2.10.0', date: '2026-12-04', title: 'Time Machine', items: [
    ['Time Machine: travel back in time through five eras — recent name changes, the Cold War, the end of the colonies, the age of empires and old city names.', 'mode:timemachine'],
    ['Spot old countries like the Soviet Union, Yugoslavia and the Ottoman Empire on the map, and learn the story behind every name after each question.', 'mode:timemachine'],
    ['Earn up to 3 stars per era, plus two new achievements: Time traveller and Historian.', 'profile:ach']
  ] },
  { v: '2.9.1', date: '2026-12-04', title: 'Globe fix', items: [
    ['Fixed the 3D globe: while spinning or zooming, a few countries (like Canada and Australia) could cover the whole globe, so the sea turned the same colour as land.', null]
  ] },
  { v: '2.9.0', date: '2026-12-04', title: 'Take off & run', items: [
    ['Pilot: fly a plane around a 3D globe and land in the right capitals. No signposts and limited fuel — radio the tower if you get lost.', 'mode:pilot'],
    ['World Run: a roguelike run of 12 stages with hearts, coins, an airport shop, random events and three bosses.', 'mode:worldrun'],
    ['Earn stars in World Run to unlock permanent perks, like an extra heart or a second wind.', 'mode:worldrun'],
    ['New achievements: Ace pilot, Globetrotter and Boss slayer.', 'profile:ach']
  ] },
  { v: '2.8.0', date: '2026-12-04', title: 'Thieves, wars & trading cards', items: [
    ['Catch the Thief: a thief is running across the world. Read the witness clues, fly to the right country and catch them before time runs out.', 'mode:thief'],
    ['World Conquest: you against three computer empires. Answer a question to take a neighbouring country — and defend yours when they attack.', 'mode:conquest'],
    ['Country Cards: collect a card for every country (with Common to Legendary rarities) and battle the computer Top Trumps-style to win more.', 'mode:trumps'],
    ['Every country you master now also adds its card to your Country Cards collection.', 'mode:trumps'],
    ['Six new achievements: Case closed, Master detective, Conqueror, Total domination, Collector and Card shark.', 'profile:ach'],
    ['Fixed: the Map Puzzle now plays its sounds.', null]
  ] },
  { v: '2.7.0', date: '2026-12-03', title: 'Millionaire, sketching, estimating & tips for you', items: [
    ['Geo Millionaire: 15 questions that get harder, up to 1,000,000 points. Use 50:50, Ask the Atlas or Swap — and walk away whenever you like.', 'mode:millionaire'],
    ['Sketch It: draw a country’s outline from memory and see how close you got, laid over the real shape.', 'mode:sketch'],
    ['Estimate It: slide to your best guess for population, size, distance or neighbours. The closer you are, the more points.', 'mode:estimate'],
    ['For you: a few suggestions on the home screen based on how you play — like countries you keep missing or a course you started. Hide any you don’t want today.', 'home:foryou'],
    ['Two new achievements: Geo Millionaire and Steady hand.', 'profile:ach']
  ] },
  { v: '2.6.0', date: '2026-12-02', title: 'Wordle, a 3D globe, the archive & courses', items: [
    ['Country Wordle: guess the country letter by letter. Green is the right spot, yellow is in the name somewhere else.', 'mode:wordle'],
    ['3D globe: tap the globe button on any map to spin a real globe instead of the flat map — drag to turn it, pinch or scroll to zoom.', 'settings:styles'],
    ['Daily Challenge archive: play any past daily you missed. Only today’s challenge counts for your streak.', 'archive'],
    ['Courses: 12 step-by-step learning paths, like the Balkans or the Caribbean. Study 5 countries, pass the quiz, then take the final test for the badge.', 'mode:courses'],
    ['Two new achievements: Graduate and Professor.', 'profile:ach']
  ] },
  { v: '2.5.0', date: '2026-12-01', title: 'Connections, ranking, A to Z & your travels', items: [
    ['Country Connections: sort 16 countries into 4 hidden groups of 4 — like “uses the euro” or “borders Russia”. You get 4 mistakes.', 'mode:connections'],
    ['Rank It: drag 5 countries into the right order by people, size, north to south, east to west or how crowded they are.', 'mode:rank'],
    ['Alphabet Challenge: name a country for every letter from A to Z against the clock. Tap a letter for a hint.', 'mode:alphabet'],
    ['My Travels: tap the countries you’ve really been to and the ones on your wishlist, and collect a travel stamp for each.', 'mode:travels'],
    ['Partly right in Connections or Rank It now still earns some points.', null],
    ['Three new achievements: Connected, A to Z and Globetrotter.', 'profile:ach']
  ] },
  { v: '2.4.0', date: '2026-11-30', title: 'Puzzles, deduction & your stats', items: [
    ['Map Puzzle: rebuild a continent by dragging each country into place — or tap the piece, then tap the map.', 'mode:puzzle'],
    ['Map Puzzle options: pick a region, play all countries or a quick 15, and hide the borders for a real challenge.', 'mode:puzzle'],
    ['Hot & Cold: find the secret country in 6 guesses. Each guess shows how far away you are and which way to go.', 'mode:hotcold'],
    ['Custom Quiz: build your own quiz from question types, regions and countries — like only your weak spots — and save it.', 'mode:custom'],
    ['Your Stats: a calendar of the days you played, accuracy over time, and your top modes and regions.', 'mode:stats'],
    ['Two new achievements: Lucky shot and Master cartographer.', 'profile:ach']
  ] },
  { v: '2.3.0', date: '2026-11-30', title: 'Release notes', items: [
    ['This list! Every update now explains what changed and where to find it, with a “Show me” button.', 'settings:news'],
    ['After an update, a message tells you which version you got, and a dot on the settings button points you here.', null]
  ] },
  { v: '2.2.0', date: '2026-11-30', title: 'Shapes, stats & your collection', items: [
    ['Country Outlines now draw themselves bit by bit. Guess early for more points (100 down to 40).', 'mode:outline'],
    ['Country Outlines: Twist mode turns or mirrors the shapes, and you can type your answer instead of picking.', 'mode:outline'],
    ['After each outline you see a mini globe showing where the country is.', 'mode:outline'],
    ['Higher or Lower has new things to compare: further north, neighbours, languages, how crowded, or Mixed.', 'mode:hilo'],
    ['Higher or Lower: play with 1 life or 3 lives.', 'mode:hilo'],
    ['Your collection: 40 things to unlock — avatars, app colours, confetti, passport covers and stamp designs.', 'profile:collection'],
    ['Six new map styles, one for finishing each World Tour region.', 'profile:collection'],
    ['Use the flag of any country in your passport as your avatar.', 'profile:collection']
  ] },
  { v: '2.1.0', date: '2026-11-30', title: 'Safety net', items: [
    ['Your progress is backed up automatically before every update. You can restore it any time.', 'settings:backup']
  ] },
  { v: '2.0.0', date: '2026-11-27', title: 'World Tour', items: [
    ['World Tour: travel through 6 regions with 5 stages each and earn up to 90 stars.', 'tour'],
    ['Passport: get a stamp for every country you master.', 'passport'],
    ['Map styles that unlock as you level up.', 'settings:styles'],
    ['Landmark Hunt: click where famous places are on the map.', 'mode:landmarks'],
    ['Odd One Out: spot the country that doesn’t belong.', 'mode:oddOne'],
    ['Which Is Closer?: compare distances between capitals.', 'mode:closer'],
    ['Flag Zoom: name the flag from a zoomed-in close-up.', 'mode:flagZoom']
  ] },
  { v: '1.2.1', date: '2026-11-26', title: 'Smoother updates', items: [
    ['Updates now arrive the first time you reopen the app.', null]
  ] },
  { v: '1.2.0', date: '2026-11-25', title: 'Language Detective', items: [
    ['Language Detective: read a sentence in its own writing system and type which language it is.', 'mode:langDetective']
  ] },
  { v: '1.1.0', date: '2026-11-25', title: 'Install anywhere', items: [
    ['Install Wayfinder as an app on iPhone, iPad, Android, Windows and Mac.', 'settings:install']
  ] },
  { v: '1.0.0', date: '2026-11-20', title: 'First release', items: [
    ['Classic quizzes: capitals, flags and typing modes.', 'mode:capitals'],
    ['Map modes: find countries, name shapes, neighbours, click capitals and Name Them All.', 'mode:locate'],
    ['Daily Challenge with a day streak.', 'home:daily'],
    ['Puzzles: Border Chain, Mystery Country, Higher or Lower and Flag Builder.', 'mode:chain'],
    ['Speed Run and Smart Practice.', 'mode:smart'],
    ['More topics: currencies, languages, US states, and rivers, mountains & seas.', 'mode:features'],
    ['Learn and study: Explore, Study Cards and Your Progress.', 'mode:explore'],
    ['Levels, XP, titles and achievements.', 'profile:ach'],
    ['Choose which countries count: the 193 UN members or all 197.', 'settings:countries']
  ] }
];
