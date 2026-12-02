// ===========================================================================
//  PUBLIC WATER QUALITY -- site behaviour
//
//  Read in this order:
//    1. chart()        a tiny bar-chart helper used by the Trends panels
//    2. CITIES         all the per-city content and settings, in one object
//    3. RESEARCH       the text-only Research panel
//    4. map setup      Leaflet map, tiles, and the variables shared below
//    5. layers         turning GeoJSON into coloured markers and popups
//    6. season summary the interactive rain-event feature (Toronto only)
//    7. panels         what the left-hand column shows, and the nav bar
//
//  Adding a city means adding one entry to CITIES. Nothing below it is
//  city-specific: every function reads what it needs from the city object.
// ===========================================================================
// Builds a vertical bar chart from [label, pct] pairs, e.g.
// chart([['0mm', 13], ['0-5mm', 14], ...])
function chart(rows) {
  const maxPct = Math.max.apply(null, rows.map(function (r) { return r[1]; }));
  const bars = rows.map(function (r) {
    const height = (r[1] / maxPct) * 100;
    return '<div class="chart-col">' +
             '<span class="chart-value">' + r[1] + '%</span>' +
             '<div class="chart-bar" style="height:' + height + '%"></div>' +
             '<span class="chart-label">' + r[0] + '</span>' +
           '</div>';
  }).join('');
  return '<div class="chart">' + bars + '</div>';
}


// CITIES: one entry per city. To add a city, copy the toronto block,
// give it a new key, and change the values.
// ---------------------------------------------------------------------------
//  CITIES -- one entry per city, and the only place city-specific text lives.
//
//  Required:  name, center, zoom, dataUrl, safeLimit
//  Optional:  recentDataUrl / parksDataUrl / seasonDataUrl  (extra map layers)
//             about / trends                                 (panel text)
//             subject, unitLabel, recentLabel, verdicts       (wording)
//             latestScale, legend                             (marker colours + key)
//
//  A city only gets a dropdown item for a panel it actually has, so Montreal
//  showing two items and Toronto three needs no special-casing.
// ---------------------------------------------------------------------------
const CITIES = {
  toronto: {
    name: 'Toronto',
    center: [43.64, -79.39],
    zoom: 11,
    dataUrl: '../data/beaches.geojson',
    recentDataUrl: '../data/beaches_recent_avg.geojson',
    parksDataUrl: '../data/nearest_parks.geojson',
    seasonDataUrl: '../data/season_data.json',
    safeLimit: 100,   // E. coli per 100 mL
    subject: 'Beach',       // used in panel titles
    unitLabel: 'beaches',   // used in the status line
    recentLabel: '3-season average',   // name of the second base layer
    verdicts: { ok: 'Safe for swimming', bad: 'Not safe for swimming' },
    // Both Toronto layers are coloured the same way, so one key serves both.
    legend: {
      title: 'E. coli (per 100 mL)',
      rows: [['#2ca02c', 'Safe (&le; 100)'],
             ['#d62728', 'Unsafe (&gt; 100)'],
             ['#1b998b', 'Nearby park']]
    },
        about: `
      <p class="lede">This map shows the water quality of beaches in Toronto, which is otherwise only accessable from going to the beach itself.</p>
      <p><strong>This map is for:</strong> Distance Swimmers, Recreational Users, and Water Quality Researchers.</p>
      <p><strong>What you can do here:</strong> On this website, you can view the water quality data for different beaches in Toronto. You can also see historical trends in water quality since 2007</p>
      <p><button type="button" id="go-season" class="jump-btn">
         See how rain affects water quality &rarr;</button></p>
      <section>
        <h2>Not in this iteration</h2>
        <ul>
          <li>Live rainfall-based risk estimates &mdash; the model exists in
              <code>precipitation_model.ipynb</code> but is not wired into the map.</li>
          <li> Montreal season summary &mdash; the QUALO network has no daily rainfall data, so the same feature cannot be built for it.</li>
          <li> Live weather updates for each beach/sampling station, I would eventually like to add this feature. 
        </ul>
      </section>
      <section>
        <h2>Where this comes from</h2>
        <ul>
          <li><a href="https://open.toronto.ca/dataset/toronto-beaches-water-quality/">Toronto Beaches Water Quality</a>, City of Toronto Open Data, Open Government Licence – Toronto, accessed 2026-09-23. I removed void E.Coli values from the dataset and kept the most recent reading, then converted into a GEOJSON file.</li>
          <li><a href="https://climate.weather.gc.ca/historical_data/search_historic_data_e.html">Historical daily precipitation</a>, Environment and Climate Change Canada, Open Government Licence – Canada, accessed 2026-10-07. I compared the precipitation data with the water quality readings for each date. Then checked if there was any correlation between unsafe readings and precipitation amounts.</li>
        </ul>
      </section>`,
    trends: `
<p>Toronto's beaches are generally safe for swimming, but there are sometimes when the water quality is poor. Over years of data collection, there have been some historical trends
         in the water quality. For example, the water quality is generally worse after heavy rain, and the warmer months show higher levels of contamination.</p>
         <p><strong>More rain in the prior 3 days means more unsafe readings:</strong></p>
      ${chart([['0mm', 13], ['0-5mm', 14], ['5-15mm', 21], ['15-30mm', 29], ['30mm+', 44]])}
      <p><strong>Water quality also varies by month:</strong></p>
      ${chart([['May', 10], ['June', 17], ['July', 21], ['August', 19], ['September', 18]])}
      <p> These charts show the percentage of unsafe readings for each category. For example, 44% of readings were unsafe when there was more than 30mm of rain in the prior 3 days. The month of July had the highest percentage of unsafe readings at 21%.</p>
      <p class="source-note"><em>Source: City of Toronto beach water quality open data; Environment and Climate Change Canada daily precipitation (TORONTO CITY station), 2007-2026.</em></p>`
  }
  ,
  // Montréal's QUALO network. Note what is NOT here: no recentDataUrl,
  // parksDataUrl or seasonDataUrl. Those layers are Toronto-only so far, and
  // the loader below treats each of them as optional rather than required.
  montreal: {
    name: 'Montréal',
    center: [45.51, -73.72],
    zoom: 10,
    // Two layers, as Toronto has: the last sample taken, and the season as a
    // whole. They tell very different stories, so both are offered.
    dataUrl: '../data/montreal_latest.geojson',
    recentDataUrl: '../data/montreal_stations.geojson',
    safeLimit: 200,   // fecal coliforms per 100 mL (MELCCFP direct-contact criterion)
    subject: 'Shoreline',
    unitLabel: 'monitoring stations',
    recentLabel: '2026 season average',
    verdicts: { ok: 'Met the limit that day', bad: 'Over the limit that day' },

    // The five bands the city uses on its own QUALO map, applied to a single
    // reading. Lowest first: markerColour() returns the first band the value
    // fits. Values below 1 fall into Excellent rather than inventing a band.
    latestScale: [
      { max: 20,       colour: '#4ca98f', label: 'Excellent (1 to 20)' },
      { max: 100,      colour: '#a8cf7a', label: 'Good (21 to 100)' },
      { max: 200,      colour: '#f2e18a', label: 'Satisfactory (101 to 200)' },
      { max: 1000,     colour: '#e8964a', label: 'Bad (201 to 1000)' },
      { max: Infinity, colour: '#e05a5a', label: 'Polluted (1001 and above)' }
    ],

    // Two layers, two keys. The season layer deliberately does NOT use the five
    // bands: a station whose geometric mean sits in "Good" can still fail the
    // certification rule on spikes, and 35 of 103 do.
    legend: {
      latest: { title: 'Fecal coliforms (CFU/100 mL)', rows: null },   // filled from latestScale
      recent: {
        title: 'QUALO certification, 2026',
        rows: [['#2ca02c', 'Met the seasonal limit'],
               ['#d62728', 'Did not meet it']]
      }
    },
    about: `
      <p class="lede">This map shows the bacteriological quality of the water along Montréal's shoreline, measured weekly through the summer at 103 monitoring stations.</p>
      <p><strong>These are not beaches.</strong> The QUALO network samples the shoreline:
         62 park shorelines, 13 street ends, 8 marinas, 7 canal and lock sites, and only
         3 named beaches. A reading says whether the water was clean enough for direct
         contact &mdash; swimming, paddling, surfing &mdash; not whether swimming is permitted there.</p>
      <p><strong>What &ldquo;safe&rdquo; means here:</strong> Québec's environment ministry (MELCCFP)
         sets a limit of <strong>200 fecal coliforms per 100 mL</strong> for activities involving
         direct contact with the water. That is a different bacterium and a different number from
         Toronto's 100 E.&nbsp;coli per 100 mL, so the two cities cannot be compared reading for reading.</p>
      <p><strong>Two layers, two questions.</strong> Use the control at the top right of the map
         to switch between them:</p>
      <ul>
        <li><strong>Latest reading</strong> &mdash; the single most recent sample at each station,
            taken 2&ndash;4 November 2026, judged against the 200 limit. 5 stations were over.</li>
        <li><strong>2026 season average</strong> &mdash; the whole season. A station earns its
            <em>QUALO certification</em> only if the geometric mean of all 26 readings stays at or
            below 200 <em>and</em> no more than 10% of its samples exceed 400. 40 stations failed.</li>
      </ul>
      <p>The gap between 5 and 40 is not an error. The season ended in dry November weather, so the
         final round of samples came back far cleaner than the summer as a whole. One reading tells
         you about one day; the season tells you what the water is usually like.</p>
      <section>
        <h2>Why the shoreline is monitored</h2>
        <p>Two reasons at once. It tells people whether they can get in the water, and it finds
           broken sewage infrastructure: a station reading high points at a problem upstream.
           Two-thirds of the Montréal agglomeration is on a combined sewer that carries
           stormwater and wastewater in one pipe, so heavy rain can push untreated sewage
           into the river &mdash; which is why readings climb after a storm.</p>
      </section>
      <section>
        <h2>Where this comes from</h2>
        <ul>
          <li><a href="https://donnees.montreal.ca/dataset/rsma-qualite-de-l-eau-en-rive-qualo">Qualité de l'eau en rive (QUALO) du réseau de suivi du milieu aquatique (RSMA)</a>,
              Ville de Montréal, accessed 2026-11-27. I joined the current season to the 2012&ndash;2025 history,
              dropped cancelled visits, and computed each station's season verdict in
              <code>montreal_quality.ipynb</code>.</li>
          <li><a href="https://donnees.montreal.ca/dataset/7ec7db2d-72e5-405c-a9ae-7f4269758178">2022 Environmental Assessment Report: Portrait of the Quality of Montréal's Water Bodies</a>,
              Ville de Montréal, accessed 2026-11-27. The certification rule and the four quality
              labels come from this report; my notebook checks itself against its published
              figure of 60 certified stations in 2022.</li>
        </ul>
      </section>`,
    trends: `
      <p>Montréal's shoreline behaves like Toronto's beaches: the more rain that fell before a
         sample was taken, the more likely that sample exceeded the limit. These figures come
         from <strong>31,001 readings across 15 seasons</strong> (2012&ndash;2026) at 103
         monitoring stations.</p>
      <p><strong>More rain in the 60 hours before sampling means more readings over 200:</strong></p>
      ${chart([['0mm', 13], ['0-5mm', 17], ['5-10mm', 24], ['10-20mm', 32], ['20mm+', 46]])}
      <p><strong>Contamination also varies through the season:</strong></p>
      ${chart([['May', 12], ['June', 22], ['July', 23], ['Aug', 24], ['Sept', 21], ['Oct', 21]])}
      <p>The city itself uses a threshold of <strong>8&nbsp;mm of rain in 24 hours</strong> to flag
         samples taken in wet conditions. Those samples exceeded the limit <strong>43%</strong> of
         the time, against <strong>16%</strong> otherwise &mdash; 2.7&times; higher.</p>
      <p><strong>The same pattern in two cities.</strong> Toronto measures E.&nbsp;coli against a
         limit of 100; Montréal measures fecal coliforms against 200, in a different water body,
         under a different agency, on a weekly rather than near-daily schedule. The share of
         readings over the limit still climbs the same way with rain &mdash; from 13% in dry
         conditions to the mid-40s after heavy rain in both cities. The relationship is not
         specific to Toronto. (The rainfall bands are not identical between the two, so it is the
         shape of the response that matches, not a reading-for-reading comparison.)</p>
      <p>Montréal can also name the mechanism. Two-thirds of the agglomeration is served by a
         <strong>combined sewer</strong> that carries stormwater and wastewater in one pipe. Heavy
         rain exceeds its capacity and untreated wastewater discharges at known outfalls, which is
         why the curve bends upward rather than rising steadily.</p>
      <p class="source-note"><em>Source: Qualité de l'eau en rive (QUALO), Réseau de suivi du milieu
         aquatique, Ville de Montréal, 2012&ndash;2026; combined sewer figure from the city's 2022
         Environmental Assessment Report.</em></p>`
  }
};


// A text-only panel: no map layer of its own, no dropdown. It exists because the
// relationship between rainfall and water quality is the finding of this project,
// and it was otherwise split across two cities' Trends panels.
const RESEARCH = {
  title: 'What the data shows',
  html: `
    <p class="lede">Rain is one of the strongest predictors of unsafe water at a public beaches and sampling sites &mdash;
       and the same pattern holds in two cities that measure different bacteria, against
       different legal limits, in different bodies of water.</p>

    <h2>What is being measured</h2>
    <p><strong>E.&nbsp;coli and fecal coliforms usually aren't what makes you ill.</strong>
       They are <em>indicator organisms</em>: both live in the intestines of warm-blooded
       animals, so finding them means sewage or animal waste has reached the water &mdash; and
       the pathogens that travel with it may be there too. Health Canada's position is that
       their presence indicates the <em>potential</em> for fecal pathogens, while noting that
       the link to any individual pathogen is highly variable. A high reading means the water
       is contaminated, not that you will certainly get sick.</p>
    <p>Illness linked to swimming in contaminated water is mostly
       <strong>gastrointestinal</strong> &mdash; diarrhoea, cramps, nausea &mdash; and comes from
       swallowing water rather than touching it. Ear, eye and skin infections are also associated.
       Most cases are mild. The risk is higher for young children, who swallow more water, and
       for older adults, pregnant people and anyone whose immune system is suppressed.</p>

    <h2>What CFU means</h2>
    <p><strong>Colony forming unit.</strong> A laboratory filters a measured volume of water,
       incubates the filter on a growth medium, and counts the colonies that appear &mdash; each
       assumed to have grown from one living bacterium. &ldquo;Per 100&nbsp;mL&rdquo; is the
       volume tested, a little under half a cup. So <strong>200 CFU/100&nbsp;mL</strong> means
       200 colonies grew from roughly half a cup of lake water.</p>

    <h2>The finding</h2>
    <p>Each city's readings were sorted by how much rain fell before the sample was taken,
       then the share of samples over that city's legal limit was counted in each band.</p>
    <table class="research-table">
      <tr><th>Rain before sampling</th><th>Toronto<br><small>E. coli over 100</small></th>
          <th>Montr&eacute;al<br><small>fecal coliforms over 200</small></th></tr>
      <tr><td>None</td><td>13%</td><td>13%</td></tr>
      <tr><td>Light</td><td>14%</td><td>17%</td></tr>
      <tr><td>Moderate</td><td>21%</td><td>24%</td></tr>
      <tr><td>Heavy</td><td>29%</td><td>32%</td></tr>
      <tr><td>Very heavy</td><td>44%</td><td>46%</td></tr>
    </table>
    <p>Dry weather puts roughly one reading in eight over the limit. After heavy rain it is
       closer to one in two &mdash; a <strong>three- to fourfold increase</strong> in both cities.</p>
    <p>Montr&eacute;al's figures come from 31,001 readings across 15 seasons (2012&ndash;2026) at 103
       shoreline stations. Toronto's come from E.&nbsp;coli sampling at 10 beaches since 2007.
       The two sets of rainfall bands are not identical, so what matches is the
       <em>shape</em> of the response, not a reading-for-reading comparison.</p>

    <h2>Why it happens</h2>
    <p>Montr&eacute;al documents the mechanism directly. Two-thirds of the agglomeration is served by a
       <strong>combined sewer</strong>: one pipe carrying both stormwater and sewage to the
       treatment plant. When heavy rain exceeds its capacity, the mixture discharges untreated
       into the river at known outfalls. The city's own reports trace individual stations'
       worst readings to specific overflow events on specific dates.</p>
    <p>That explains the shape of the curve. Contamination does not rise steadily with rainfall &mdash;
       it jumps once a threshold is crossed and the system starts overflowing. Montr&eacute;al uses
       <strong>8&nbsp;mm of rain in 24 hours</strong> to flag samples taken in wet conditions.
       Past that line, <strong>43%</strong> of samples exceeded the limit, against
       <strong>16%</strong> below it.</p>

    <h2>Where the beach is matters as much as how much it rained</h2>
    <p>Rain does not affect every beach equally. Grouping Toronto's beaches by the kind of
       shoreline they sit on, across all readings since 2007:</p>
    <ul>
      <li><strong>River or creek mouth &mdash; 38% unsafe.</strong> Runoff arrives concentrated,
          carrying whatever the watershed collected.</li>
      <li><strong>Enclosed by a breakwall &mdash; 24%.</strong> The structure that makes the water
          calm also stops it flushing.</li>
      <li><strong>Open mainland shore &mdash; 12%.</strong> Exposed to wave action that disperses
          contamination.</li>
      <li><strong>Exposed island &mdash; 8%.</strong> Furthest from storm drains and river mouths.</li>
    </ul>
    <p>A river-mouth beach on a dry day can be riskier than an island beach after rain. Rainfall
       sets the overall risk; geography decides who absorbs it.</p>

    <h2>What this means if you are going swimming</h2>
    <p>Readings are published after a lab result, which takes about a day. Rainfall is known
       immediately. So the most useful question is not &ldquo;what was yesterday's number&rdquo; but
       <strong>&ldquo;has it rained in the last two days, and what kind of shoreline am I standing
       on?&rdquo;</strong></p>
    <p>If 8&nbsp;mm or more has fallen in the past 24&ndash;48 hours, treat a river-mouth or
       enclosed beach as suspect regardless of the last published reading.</p>

    <h2>What this does not show</h2>
    <ul>
      <li><strong>Correlation, not a forecast.</strong> A logistic regression on antecedent rainfall
          for Toronto reaches an AUC of 0.65 &mdash; better than chance, not good enough to tell
          an individual swimmer their beach is safe today. It is not wired into the map.</li>
      <li><strong>Rain is not the only cause.</strong> Waterfowl, wind direction, water temperature
          and lake currents all matter and are not modelled here.</li>
      <li><strong>The two cities are not directly comparable.</strong> Different bacteria, different
          limits, different sampling frequency &mdash; weekly in Montr&eacute;al, near-daily in Toronto.</li>
      <li><strong>Montr&eacute;al's stations are not beaches.</strong> Most are park shorelines, street
          ends and marinas where swimming is not necessarily permitted.</li>
    </ul>

    <p class="source-note"><em>Sources: City of Toronto Open Data; Environment and Climate Change
       Canada; Qualit&eacute; de l'eau en rive (QUALO), Ville de Montr&eacute;al, 2012&ndash;2026.
       Analysis in <code>notebooks/</code>. Indicator-organism framing and health effects from
       <a href="https://www.canada.ca/en/health-canada/services/publications/healthy-living/recreational-water-quality-guidelines-indicators-fecal-contamination.html">Guidelines
       for Canadian Recreational Water Quality: Indicators of Fecal Contamination</a>, Health Canada.</em></p>`
};


// ---------------------------------------------------------------------------
//  THE MAP, and the variables every function below shares.
//
//  preferCanvas draws markers onto one canvas instead of making an SVG element
//  each. With 103 Montreal stations that is noticeably smoother to pan.
// ---------------------------------------------------------------------------
const map = L.map('map', { preferCanvas: true })

// Base map: OpenStreetMap. It is hosted locally through github pages, so the map works offline. Attribution is required by the OSM licence.
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
}).addTo(map);

let marksAdded = false;    // the favourites panel is added once, not per city

const colours = { safe: '#2ca02c', unsafe: '#d62728' };

let latestLayer = null;    // the "latest reading" markers
let recentLayer = null;    // the "recent seasons average" markers
let parksLayer = null;     // the nearby-parks markers + dotted lines (independent overlay)
let layersControl = null;  // the layer switcher (top right)
let currentCity = null;    // city which map is on now

// --- rain-event playback state -------------------------------------------
// Normally these stay null and the map behaves exactly as before. They are
// only set while the reader is stepping through the days after a heavy rain.
let latestGeo = null;      // the raw beaches.geojson, reused for its geometry
let eventLayer = null;     // the markers for one past day
let seasonView = null;     // { eventDate, dayOffset, displayDate, restoreTo }

// ---------------------------------------------------------------------------
//  LAYERS -- GeoJSON in, coloured markers with popups out.
// ---------------------------------------------------------------------------
// Builds one coloured-marker layer from GeoJSON, using the given function
// to write each marker's popup text.
// A `scale` is a list of bands, lowest first, each with a `max` and a colour.
// Montreal's latest-reading layer uses the five bands the city's own QUALO map
// uses, so a reader who has seen theirs recognises ours. Without a scale the
// marker is simply safe or unsafe:
//   - Montreal's features carry `unsafe` already worked out, because its
//     seasonal rule is a geometric mean plus a cap on spikes;
//   - Toronto has no such key and falls through to the threshold test.

function markerColour(p, city, scale) {
  if (scale) {
    for (let i = 0; i < scale.length; i++) {
      if (p.avg_ecoli <= scale[i].max) { return scale[i].colour; }
    }
  }
  const unsafe = p.unsafe !== undefined ? p.unsafe : p.avg_ecoli > city.safeLimit;
  return unsafe ? colours.unsafe : colours.safe;
}

// Turns a GeoJSON FeatureCollection into a Leaflet layer of coloured circles.
// `popupFn` decides what each popup says; `scale` is optional and, when given,
// colours by value band instead of safe/unsafe.
function makeLayer(data, city, popupFn, scale) {
  return L.geoJSON(data, {
    pointToLayer: function (feature, latlng) {
      return L.circleMarker(latlng, {
        radius: 8, stroke: true, color: '#000', weight: 1,
        fillColor: markerColour(feature.properties, city, scale), fillOpacity: 0.8
      });
    },
    onEachFeature: function (feature, layer) {
      layer.bindPopup(popupFn(feature.properties, city));
    }
  });
}

// What kind of shoreline a beach sits on explains a lot of its record, so it
// goes in every popup. Share of beach-days unsafe since 2007, per category.
const CATEGORY_RATE = {
  'River/creek mouth': 38,
  'Breakwall (enclosed)': 24,
  'Open mainland': 12,
  'Exposed island': 8
};

// The trailing italic line in every popup: what kind of place this is, and how
// often it goes over the limit. Montreal carries that percentage in its own data
// (`category_rate`); Toronto has no such key and is looked up in CATEGORY_RATE above.
function categoryLine(p) {
  if (!p.category) { return ''; }
  // A feature may carry its own rate (Montreal does); fall back to Toronto's
  // table for data written before that property existed.
  if (p.category_rate !== undefined) {
    return '<br><em>' + p.category + '</em> — ' + p.category_rate + '% of readings over the limit';
  }
  const rate = CATEGORY_RATE[p.category];
  return '<br><em>' + p.category + '</em>' +
         (rate ? ' — ' + rate + '% of readings unsafe since 2007' : '');
}

// One reading on one day, judged against the city's single-sample limit.
// The wording comes from the city, because "safe for swimming" is a promise
// Toronto's beaches can make and Montreal's shoreline stations cannot.
function latestPopup(p, city) {
  const words = city.verdicts || { ok: 'Safe for swimming', bad: 'Not safe for swimming' };
  const unsafe = p.unsafe !== undefined ? p.unsafe : p.avg_ecoli > city.safeLimit;
  const label = p.indicator || 'Average E. coli';
  const unit = p.unit || 'per 100 mL';
  const when = p.n_readings > 1
    ? 'Sampled ' + p.date + ' (' + p.n_readings + ' readings)'
    : 'Sampled ' + p.date;

  return '<strong>' + p.beach_name + '</strong><br>' +
    (unsafe ? words.bad : words.ok) + '<br>' +
    label + ': ' + p.avg_ecoli + ' ' + unit + '<br>' +
    when +
    categoryLine(p);
}

// One past day's readings, drawn on the beaches' existing geometry. Nothing
// new is fetched: beaches.geojson already carries each beach's location, name
// and category, so only the E. coli number is swapped in per date.
// A beach with no sample that day is its own state, not a gap -- showing it
// at its previous value would imply a reading that was never taken.
function makeEventLayer(dateStr, city) {
  const ids = seasonData.beach_ids;
  const row = seasonData.beach_readings.find(function (r) { return r[0] === dateStr; });
  const values = row ? row[1] : null;

  const features = latestGeo.features.map(function (f) {
    const i = ids.indexOf(f.properties.beach_id);
    const reading = (values && i >= 0) ? values[i] : null;
    const props = Object.assign({}, f.properties, { avg_ecoli: reading, obs_date: dateStr });
    return { type: 'Feature', geometry: f.geometry, properties: props };
  });

  return L.geoJSON({ type: 'FeatureCollection', features: features }, {
    pointToLayer: function (feature, latlng) {
      const v = feature.properties.avg_ecoli;
      if (v === null) {
        // hollow as well as yellow, so it still reads as "no data" without colour
        return L.circleMarker(latlng, {
          radius: 7, stroke: true, color: '#b8860b', weight: 2,
          fillColor: '#e8c547', fillOpacity: 0.25
        });
      }
      return L.circleMarker(latlng, {
        radius: 8, stroke: true, color: '#000', weight: 1,
        fillColor: v > city.safeLimit ? colours.unsafe : colours.safe, fillOpacity: 0.8
      });
    },
    onEachFeature: function (feature, layer) {
      const p = feature.properties;
      if (p.avg_ecoli === null) {
        layer.bindPopup('<strong>' + p.beach_name + '</strong><br>' +
          'Not sampled on ' + p.obs_date + categoryLine(p));
        return;
      }
      layer.bindPopup('<strong>' + p.beach_name + '</strong><br>' +
        (p.avg_ecoli > city.safeLimit ? 'Not safe for swimming' : 'Safe for swimming') + '<br>' +
        'E. coli: ' + p.avg_ecoli + ' per 100 mL<br>' +
        'Measured ' + p.obs_date + categoryLine(p));
    }
  });
}

// The aggregate layer. Toronto averages several seasons; Montreal summarises one
// season against the QUALO certification rule, which is a different kind of
// judgement and so gets its own wording.
function recentPopup(p, city) {
  const label = p.indicator || 'Average E. coli';
  const unit = p.unit || 'per 100 mL';

  if (p.certified !== undefined) {
    // A station can sit well under the limit on average and still fail, because
    // the rule also caps how often it may spike. Without this line the popup
    // reads as a contradiction: a failing verdict next to a number under the limit.
    const spikes = p.pct_over_400 !== undefined
      ? '<br>' + p.pct_over_400 + '% of samples over 400 (at most 10% allowed)'
      : '';
    return '<strong>' + p.beach_name + '</strong><br>' +
      (p.certified ? 'Met the seasonal limit' : 'Did not meet the seasonal limit') + '<br>' +
      label + ': ' + p.avg_ecoli + ' ' + unit + spikes + '<br>' +
      p.season + ' season (' + p.n_readings + ' readings, to ' + p.date + ')' +
      categoryLine(p);
  }

  const verdict = p.avg_ecoli > city.safeLimit ? 'Usually not safe for swimming' : 'Usually safe for swimming';
  return '<strong>' + p.beach_name + '</strong><br>' +
    verdict + '<br>' +
    label + ': ' + p.avg_ecoli + ' ' + unit + '<br>' +
    'Averaged over the last ' + p.seasons_used + ' seasons' +
    categoryLine(p);
}

// A separate layer: the nearest park to each beach, for when swimming isn't
// advised. Styled differently (teal squares) so it reads as "a different kind
// of thing" from the red/green safety dots, not a third safety category.
function makeParksLayer(data) {
  return L.geoJSON(data, {
    pointToLayer: function (feature, latlng) {
      return L.circleMarker(latlng, {
        radius: 6, stroke: true, color: '#000', weight: 1,
        fillColor: '#1b998b', fillOpacity: 0.85
      });
    },
    onEachFeature: function (feature, layer) {
      const p = feature.properties;
      layer.bindPopup('<strong>' + p.park_name + '</strong><br>' +
        'Nearest to ' + p.nearest_to_beach + '<br>' +
        p.distance_km + ' km away');
    }
  });
}

// A dotted line from each beach to its nearest park. Built client-side from
// data already fetched -- beachData has each beach's own coordinates, parksData
// has each park's coordinates and which beach it belongs to (nearest_to_beach).
// No new data file needed, just matching the two up by beach name.
function makeParkLines(beachData, parksData) {
  const lines = parksData.features.map(function (parkFeature) {
    const beachFeature = beachData.features.find(function (f) {
      return f.properties.beach_name === parkFeature.properties.nearest_to_beach;
    });
    if (!beachFeature) { return null; }

    const beachLatLng = [beachFeature.geometry.coordinates[1], beachFeature.geometry.coordinates[0]];
    const parkLatLng = [parkFeature.geometry.coordinates[1], parkFeature.geometry.coordinates[0]];
    return L.polyline([beachLatLng, parkLatLng], {
      color: '#1b998b', weight: 2, opacity: 0.7, dashArray: '6, 6'
    });
  }).filter(Boolean);

  return L.layerGroup(lines);
}
// ---- Season summary -------------------------------------------------------
// The reader picks a year and a rainfall threshold; the page works out which
// days that year had that much rain, and what happened to the beaches after.
// The maths here mirrors beach_season_case_study.ipynb.
let seasonData = null;   // the JSON, cached after its first load

// Date arithmetic on "YYYY-MM-DD" strings. Parsed and stepped in UTC on
// purpose: doing it in local time shifts the date across the timezone offset.
function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// How many days from one date to another. Needed because beaches aren't sampled
// every single day -- a reading's position in the list is not its day number.
function daysBetween(a, b) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}

// Draws every event of a season on one set of axes, so they can be compared:
// days since the rain across the bottom, % of beaches unsafe up the side.
// Hand-built SVG -- no charting library.
function seasonPlot(events, baseline, daysAfter) {
  const W = 320, H = 212;
  const L = 34, R = 8, T = 10, B = 54;    // margins
  const pw = W - L - R, ph = H - T - B;   // plot area
  // Deliberately avoids the map's colours: red, green and teal already mean
  // "unsafe", "safe" and "nearby park" in the legend beside this chart.
  const palette = ['#1f77b4', '#ff7f0e', '#7b4397', '#8c564b', '#555555'];

  const x = function (day) { return L + (day / daysAfter) * pw; };
  // SVG's y axis grows downward, so a HIGH percentage maps to a SMALL y
  const y = function (pct) { return T + ph - (pct / 100) * ph; };

  let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' +
            'Percentage of beaches unsafe in the days following each heavy rain day">';

  // horizontal gridlines, fixed 0-100% so the axis never silently rescales
  [0, 25, 50, 75, 100].forEach(function (p) {
    svg += '<line x1="' + L + '" y1="' + y(p) + '" x2="' + (L + pw) + '" y2="' + y(p) +
           '" stroke="#e5e7ef" stroke-width="1"/>' +
           '<text x="' + (L - 5) + '" y="' + (y(p) + 3) + '" font-size="9" fill="#666" ' +
           'text-anchor="end">' + p + '%</text>';
  });

  for (let d = 0; d <= daysAfter; d++) {
    svg += '<text x="' + x(d) + '" y="' + (T + ph + 13) + '" font-size="9" fill="#666" ' +
           'text-anchor="middle">' + d + '</text>';
  }
  svg += '<text x="' + (L + pw / 2) + '" y="' + (T + ph + 26) + '" font-size="9" fill="#555" ' +
         'text-anchor="middle">days since the heavy rain</text>';

  svg += '<line x1="' + L + '" y1="' + y(baseline) + '" x2="' + (L + pw) + '" y2="' + y(baseline) +
         '" stroke="#888" stroke-width="1" stroke-dasharray="4,3"/>';

  // one line per event; shape alternates as well as colour, so the series are
  // still tellable apart without relying on colour
  events.forEach(function (ev, i) {
    const c = palette[i % palette.length];
    svg += '<polyline points="' + ev.days.map(function (d) { return x(d[0]) + ',' + y(d[1]); }).join(' ') +
           '" fill="none" stroke="' + c + '" stroke-width="2"/>';
    ev.days.forEach(function (d) {
      svg += (i % 2 === 0)
        ? '<circle cx="' + x(d[0]) + '" cy="' + y(d[1]) + '" r="3.5" fill="' + c + '"/>'
        : '<rect x="' + (x(d[0]) - 3) + '" y="' + (y(d[1]) - 3) + '" width="6" height="6" fill="' + c + '"/>';
    });
  });

  let lx = L;
  const ly = H - 12;
  events.forEach(function (ev, i) {
    const c = palette[i % palette.length];
    svg += (i % 2 === 0)
      ? '<circle cx="' + (lx + 4) + '" cy="' + (ly - 3) + '" r="3.5" fill="' + c + '"/>'
      : '<rect x="' + (lx + 1) + '" y="' + (ly - 6) + '" width="6" height="6" fill="' + c + '"/>';
    svg += '<text x="' + (lx + 12) + '" y="' + ly + '" font-size="9" fill="#333">' + ev.date.slice(5) + '</text>';
    lx += 54;
  });
  svg += '<line x1="' + lx + '" y1="' + (ly - 3) + '" x2="' + (lx + 10) + '" y2="' + (ly - 3) +
         '" stroke="#888" stroke-width="1" stroke-dasharray="3,2"/>' +
         '<text x="' + (lx + 14) + '" y="' + ly + '" font-size="9" fill="#333">baseline</text>';

  return svg + '</svg>';
}

// The analysis behind the Season Summary, and the only function here that does
// real arithmetic. Given a year and a "heavy rain" figure in mm, it finds that
// season's rain events and measures what happened at the beaches over the days
// that followed. It validates its inputs first and returns { error } or
// { warning } rather than throwing, so a word typed into the year box produces a
// readable sentence instead of "NaN".
function summariseSeason(data, year, thresh) {
  const yearStr = String(year);

    // Did they actually type numbers? A number input hands back "" for anything
  // it can't parse, so "hello" and an empty box arrive here identically as NaN.
  const all = data.beach_days;
  const firstYear = all[0][0].slice(0, 4);
  const lastYear = all[all.length - 1][0].slice(0, 4);

  if (!Number.isFinite(year)) {
    return { error: 'Please enter a valid year between ' + firstYear + ' and ' + lastYear + '.' };
  }
  if (!Number.isFinite(thresh)) {
    return { warning: 'Please enter a rainfall amount in millimetres \u2014 for example 25.' };
  }
    if (thresh <= 0) {
    return { warning: 'Rainfall can\'t be zero or negative. Try a number above 0.' };
  }
  // Is there a season for that year at all?
  const inYear = data.beach_days.filter(function (r) { return r[0].slice(0, 4) === yearStr; });
  if (inYear.length === 0) {
     return { error: 'No beach data for ' + year + '. Pick a year between ' +
                    firstYear + ' and ' + lastYear + '.' };
  }

  // Is the threshold a number that can tell you anything?
  let maxRain = 0;
  data.rain.forEach(function (r) { if (r[1] > maxRain) { maxRain = r[1]; } });
  if (!(thresh > 0)) {
    return { warning: 'A threshold of ' + thresh + 'mm counts every day as heavy rain, ' +
                      'so the result would say nothing. Try a number above 0.' };
  }
  if (thresh > maxRain) {
    return { warning: 'No day since 2007 saw ' + thresh + 'mm of rain — the wettest was ' +
                      maxRain + 'mm. Try a lower threshold.' };
  }

  // The season's own span, and how often beaches were unsafe across all of it
  const seasonStart = inYear[0][0];
  const seasonEnd = inYear[inYear.length - 1][0];
  let sampled = 0, unsafe = 0;
  inYear.forEach(function (r) { sampled += r[1]; unsafe += r[2]; });
  const baseline = Math.round((unsafe / sampled) * 100);

  // Heavy rain days inside the sampling season, and the days that followed
  const events = [];
  data.rain.forEach(function (r) {
    if (r[0].slice(0, 4) !== yearStr || r[1] < thresh) { return; }
    if (r[0] < seasonStart || r[0] > seasonEnd) { return; }  // no beach data to compare against
    const windowEnd = addDays(r[0], data.days_after);
    const days = inYear
      .filter(function (b) { return b[0] >= r[0] && b[0] <= windowEnd; })
      .map(function (b) { return [daysBetween(r[0], b[0]), Math.round((b[2] / b[1]) * 100)]; });
    events.push({ date: r[0], mm: r[1], days: days });
  });

  return { seasonStart: seasonStart, seasonEnd: seasonEnd, baseline: baseline,
           events: events, daysAfter: data.days_after };
}

// Turns what summariseSeason() worked out into the HTML string the panel shows.
// Kept separate from the arithmetic so the wording can change without touching
// the analysis -- and so the three error, warning and normal cases each get
// their own sentence rather than a blank panel.
function renderSeason(result, year, thresh) {
  if (result.error) {
    return '<p style="color:#b3261e"><strong>' + result.error + '</strong></p>';
  }
  if (result.warning) {
    return '<p style="color:#8a6d00"><strong>That won\'t tell you much.</strong> ' + result.warning + '</p>';
  }

  let html = '<p>The ' + year + ' season ran ' + result.seasonStart + ' to ' + result.seasonEnd +
             '. Across the whole season, <strong>' + result.baseline + '%</strong> of readings were unsafe.</p>';

  if (result.events.length === 0) {
    return html + '<p>No day in that season had ' + thresh + 'mm of rain or more, so there is nothing ' +
                  'to compare. Try a lower threshold.</p>';
  }

  html += '<p>' + result.events.length + ' day(s) reached ' + thresh + 'mm or more. Each line below ' +
          'follows one of them through the days that came after:</p>' +
          seasonPlot(result.events, result.baseline, result.daysAfter) +
          '<ul>';
  result.events.forEach(function (ev) {
    html += '<li><button type="button" class="event-pick" data-event="' + ev.date + '" data-mm="' + ev.mm +
            '" style="background:none;border:none;padding:0;color:#1f77b4;text-decoration:underline;' +
            'cursor:pointer;font:inherit"><strong>' + ev.date + '</strong> — ' + ev.mm +
            'mm of rain</button> — see it on the map</li>';
  });
  return html + '</ul><p class="source-note"><em>The dashed line is the season baseline of ' +
                result.baseline + '%. Points above it mean water quality was worse than usual.</em></p>';
}

// Builds the Season Summary panel: the form first, then the result underneath.
// This is the feature the three A3 tests cover. The form's submit is the EVENT,
// run() below is the HANDLER, and writing into #season-out is the UPDATE.
function showSeason(key) {
  const panel = document.getElementById('panel-text');

  function run() {
    // New parameters may not contain the event being viewed, so leave that view
    exitEventMode(true);

    const year = parseInt(document.getElementById('season-year').value, 10);
    const thresh = parseFloat(document.getElementById('season-mm').value);
    document.getElementById('season-out').innerHTML = renderSeason(
      summariseSeason(seasonData, year, thresh), year, thresh);

    // Each listed event becomes a way into the map view of that day
    document.querySelectorAll('#season-out .event-pick').forEach(function (btn) {
      btn.addEventListener('click', function () {
        enterEventMode(btn.dataset.event, btn.dataset.mm);
      });
    });
  }

  function build() {
    panel.innerHTML =
      '<p>Pick a season and a rainfall threshold to see how water quality reacted after heavy rain.</p>' +
      '<div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin-bottom:12px">' +
        '<label>Year<br><input id="season-year" type="number" value="2021" style="width:85px"></label>' +
        '<label>Heavy rain (mm)<br><input id="season-mm" type="number" value="25" style="width:85px"></label>' +
        '<button id="season-go" type="button">Show</button>' +
      '</div><div id="season-out"></div>';
    document.getElementById('season-go').addEventListener('click', run);
    run();
  }

  if (seasonData) { build(); return; }

  panel.innerHTML = '<p>Loading season data ...</p>';
  fetch(CITIES[key].seasonDataUrl)
    .then(function (r) {
      if (!r.ok) { throw new Error('HTTP ' + r.status + ' loading ' + CITIES[key].seasonDataUrl); }
      return r.json();
    })
    .then(function (d) { seasonData = d; build(); })
    .catch(function (err) {
      panel.innerHTML = '<p>Could not load the season data. Open the console (F12) for details.</p>';
      console.error(err);
    });
}

// ---------------------------------------------------------------------------
//  PANELS AND NAVIGATION -- the left-hand column and the buttons above it.
// ---------------------------------------------------------------------------
// "Latest reading" / "3-season average" are base layers, so Leaflet treats them
// as mutually exclusive -- they're the same points, and showing both at once
// would just stack two sets of markers. "Nearby parks" is an overlay because it
// sits at different locations and is meant to be seen alongside either one.
// While a rain event is being viewed, it joins as a third base layer, so the
// switcher always names what is actually on the map.
function rebuildLayersControl() {
  if (layersControl) { map.removeControl(layersControl); }
  // A city may not have every layer, so each one is named only when it exists --
  // otherwise the switcher offers a choice that would blank the map.
  const named = CITIES[currentCity] || {};
  const bases = {};
  bases[named.latestLabel || 'Latest reading'] = latestLayer;
  if (recentLayer) { bases[named.recentLabel || '3-season average'] = recentLayer; }
  if (eventLayer) { bases['Rain event'] = eventLayer; }
  const overlays = {};
  if (parksLayer) { overlays['Nearby parks'] = parksLayer; }
  layersControl = L.control.layers(bases, overlays).addTo(map);
}

// --- rain-event playback --------------------------------------------------

// The small white banner over the map while a past rain day is showing. It exists
// so the reader is never looking at historical markers without being told the date.
// Hidden whenever seasonView is null, which is the normal state.
function drawEventBanner() {
  const banner = document.getElementById('event-banner');
  if (!seasonView) { banner.hidden = true; banner.innerHTML = ''; return; }

  let html = '<strong>' + seasonView.displayDate + '</strong>' +
             '<span style="color:#5b6477">day ' + seasonView.dayOffset +
             ' after ' + seasonView.mm + 'mm</span>';
  for (let d = 0; d <= seasonData.days_after; d++) {
    const on = d === seasonView.dayOffset;
    html += '<button type="button" data-day="' + d + '" style="min-width:24px;padding:2px 6px;' +
            'cursor:pointer;border:1px solid #bbb;border-radius:3px;' +
            (on ? 'background:#1f77b4;color:#fff;font-weight:bold' : 'background:#fff') + '">' + d + '</button>';
  }
  html += '<button type="button" id="event-exit" style="margin-left:4px;padding:2px 8px;cursor:pointer;' +
          'border:1px solid #bbb;border-radius:3px;background:#fff">back to latest</button>';
  banner.innerHTML = html;
  banner.hidden = false;

  banner.querySelectorAll('[data-day]').forEach(function (b) {
    b.addEventListener('click', function () { setEventDay(parseInt(b.dataset.day, 10)); });
  });
  document.getElementById('event-exit').addEventListener('click', function () { exitEventMode(true); });
}

// Moves the playback to `offset` days after the rain event: swaps in a fresh
// marker layer for that date, re-registers it with the switcher, and redraws the
// banner. Called by the day buttons and once by enterEventMode with 0.
function setEventDay(offset) {
  seasonView.dayOffset = offset;
  seasonView.displayDate = addDays(seasonView.eventDate, offset);

  if (eventLayer) { map.removeLayer(eventLayer); }
  eventLayer = makeEventLayer(seasonView.displayDate, CITIES[currentCity]).addTo(map);
  rebuildLayersControl();      // the new layer object has to be the one registered
  drawEventBanner();
}

// Starts rain-event playback. Remembers which layer the reader was on so
// exitEventMode can put it back, hides the live layers, then shows day 0.
// Does nothing unless both the beach geometry and the season data are loaded.
function enterEventMode(eventDate, mm) {
  if (!latestGeo || !seasonData) { return; }
  const restoreTo = (recentLayer && map.hasLayer(recentLayer)) ? 'recent' : 'latest';
  if (latestLayer) { map.removeLayer(latestLayer); }
  if (recentLayer) { map.removeLayer(recentLayer); }

  seasonView = { eventDate: eventDate, mm: mm, dayOffset: 0, displayDate: eventDate, restoreTo: restoreTo };
  renderLegend();   // adds the 'not sampled' key
  setEventDay(0);
}

// `restore` is false when the reader left by picking another layer themselves --
// Leaflet has already put that layer on the map, so putting one back would fight them.
function exitEventMode(restore) {
  if (!seasonView) { return; }
  const restoreTo = seasonView.restoreTo;   // read before clearing the state
  if (eventLayer) { map.removeLayer(eventLayer); eventLayer = null; }
  seasonView = null;
  renderLegend();   // drops the 'not sampled' key
  drawEventBanner();
  if (restore) {
    const back = (restoreTo === 'recent') ? recentLayer : latestLayer;
    if (back) { back.addTo(map); }
  }
  rebuildLayersControl();
}

// The legend has to describe what is actually drawn, and that depends on both
// the city and which layer is showing -- so it is built here rather than written
// once into index.html.
function renderLegend() {
  const city = CITIES[currentCity];
  const box = document.querySelector('.legend');
  if (!city || !city.legend || !box) { return; }

  // A city may key its legend per layer, or give one key for both.
  const showingRecent = Boolean(recentLayer && map.hasLayer(recentLayer));
  const spec = city.legend.rows
    ? city.legend
    : (showingRecent ? city.legend.recent : city.legend.latest);

  // A per-layer key may take its rows straight from that layer's colour scale,
  // so the swatches can never drift from the colours on the map.
  const rows = spec.rows || city.latestScale.map(function (b) {
    return [b.colour, b.label];
  });

  let html = '<strong>' + spec.title + '</strong><br>' +
    rows.map(function (r) {
      return '<span style="background:' + r[0] + '"></span>' + r[1];
    }).join('<br>');

  // Rebuilt every time, so this is derived from the map's state rather than
  // left sitting in the DOM where the next redraw would lose it.
  if (seasonView) {
    html += '<br><span style="background:#e8c547;border:2px solid #b8860b;' +
            'box-sizing:border-box"></span>Not sampled that day';
  }
  box.innerHTML = html;
}

// Picking any other base layer leaves the event behind
map.on('baselayerchange', function (e) {
  if (seasonView && e.layer !== eventLayer) { exitEventMode(false); }
  renderLegend();   // the key follows the layer
});

// Shows one panel for one city, and switches city first if needed. 'season'
// builds its own content and returns early; 'about' and 'trends' are just HTML
// read straight off the city object as city[section].
function showSection(key, section) {
  const city = CITIES[key];
  if (key !== currentCity) { showCity(key); }
  if (seasonView && section !== 'season') { exitEventMode(true); }

  const subject = city.subject || 'Beach';
  const titles = {
    about: city.name + ' ' + subject + ' Water Quality',
    trends: city.name + ' Historical Quality Trends',
    season: city.name + ' Season Summary'
  };
  document.getElementById('panel-title').textContent = titles[section];
  if (section === 'season') { showSeason(key); return; }   // builds its own content
  document.getElementById('panel-text').innerHTML = city[section];

  // The About panel carries a shortcut into the Season Summary, because testers
  // did not realise the city dropdown was a menu. Wired after innerHTML, since
  // that replaces the elements every time the panel is drawn.
  const jump = document.getElementById('go-season');
  if (jump) { jump.addEventListener('click', function () { showSection(key, 'season'); }); }
}
// Shown when the data fails to load. The legend is hidden at the same time: a key
// promising red and green markers is worse than no key when there are no markers.
function showMapError(message) {
  const box = document.getElementById('map-error');
  box.innerHTML = '<strong>Map data unavailable</strong><br>' + message;
  box.hidden = false;
  document.querySelector('.legend').hidden = true;  // stop promising markers that aren't there
}

function clearMapError() {
  document.getElementById('map-error').hidden = true;
  document.querySelector('.legend').hidden = false;
}
// Switches the whole map to another city: moves the view, removes the old layers,
// fetches the new ones, then rebuilds the switcher and the legend.
//
// Only dataUrl is required. A city without recentDataUrl, parksDataUrl or
// seasonDataUrl gets null layers and a shorter switcher rather than an error --
// which is how Montreal works with two layers while Toronto has three.
function showCity(key) {
  const city = CITIES[key];

  // Highlight the active button
  document.querySelectorAll('#city-bar [data-city]').forEach(function (btn) {
    btn.classList.toggle('active', btn.dataset.city === key);
  });
  const rb = document.getElementById('nav-research');
  if (rb) { rb.classList.remove('active'); }
  currentCity = key;

  // The "My beaches" favourites panel is bound to Toronto's layer: rememberMarks
  // takes a snapshot of the layer it is handed, and it is only called once, on the
  // first load. On any other city it would advertise a Save button that does not
  // exist in that city's popups, so hide it rather than show an instruction the
  // reader cannot follow. Hiding the parent, not the panel, because Leaflet wraps
  // every control in its own positioning div -- left behind, it still eats clicks.
  const marks = document.querySelector('.geog464-marks');
  if (marks && marks.parentElement) {
    marks.parentElement.style.display = (key === 'toronto') ? '' : 'none';
  }

  // Update the About panel and move the map

  document.getElementById('status').textContent = 'Loading data ...';
  map.setView(city.center, city.zoom);

  // Remove the previous city's layers and layer switcher
  if (latestLayer) { map.removeLayer(latestLayer); }
  if (recentLayer) { map.removeLayer(recentLayer); }
  if (parksLayer) { map.removeLayer(parksLayer); }
  if (layersControl) { map.removeControl(layersControl); }

  function loadJSON(url) {
    return fetch(url).then(function (response) {
      if (!response.ok) { throw new Error('HTTP ' + response.status + ' loading ' + url); }
      return response.json();
    });
  }

  // Only dataUrl is required. A city without the extra layers resolves them as
  // null rather than fetching "undefined", which would 404 and send a perfectly
  // good load into the .catch below.
  function loadOptional(url) {
    return url ? loadJSON(url) : Promise.resolve(null);
  }

  Promise.all([loadJSON(city.dataUrl), loadOptional(city.recentDataUrl), loadOptional(city.parksDataUrl)])
    .then(function (results) {

      clearMapError();
      const latestData = results[0];
      const recentData = results[1];
      const parksData = results[2];

      latestLayer = makeLayer(latestData, city, latestPopup, city.latestScale).addTo(map);

            if (!marksAdded) {
        // topleft: memory.js already owns topright, and stacking all three
        // there buries the layer switcher
        rememberMarks(map, latestLayer, { idField: 'beach_id', nameField: 'beach_name',
                                          title: 'My beaches', position: 'topleft' });
        marksAdded = true;
      }

      recentLayer = recentData ? makeLayer(recentData, city, recentPopup) : null;
      parksLayer = parksData ? L.layerGroup([
        makeParkLines(latestData, parksData),   // drawn first, so dots sit on top
        makeParksLayer(parksData)
      ]) : null;

      latestGeo = latestData;   // kept so a past day can reuse this geometry

      // Fill the header's testing date from the data, so it can never go stale.
      const dates = latestData.features.map(function (f) { return f.properties.date; }).filter(Boolean);
      const stamp = document.getElementById('last-tested');
      if (stamp && dates.length) {
        stamp.textContent = new Date(dates.sort().pop() + 'T00:00:00Z')
          .toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
      }

      rebuildLayersControl();
      renderLegend();

      document.getElementById('status').textContent =
        'Showing ' + latestData.features.length + ' ' +
        (city.unitLabel || 'beaches') + ' in ' + city.name + '.';
    })
   .catch(function (err) {
      showMapError('The beach readings could not be loaded. Check your connection and reload the page.');
      document.getElementById('status').textContent = 'Beach data unavailable.';
      console.error(err);
  });
}

// Close every open dropdown
function closeMenus() {
  document.querySelectorAll('.city-menu.open').forEach(function (m) {
    m.classList.remove('open');
  });
}

// The items in each city's dropdown: [section key, label shown]
// Each key here matches a property name on the city object, which is how
// showSection finds the text: city[section]. Because the lookup is dynamic, a
// search for "city.about" finds nothing -- the `about` and `trends` properties in
// CITIES are used, despite looking unreferenced.
const SECTIONS = [['about', 'About'], ['trends', 'Historical trends'], ['season', 'Season summary']];

// Builds the nav bar: one dropdown per city, then the Research button. This runs
// once, when the page loads, so adding a city to CITIES is enough to get a button.
const bar = document.getElementById('city-bar');
Object.keys(CITIES).forEach(function (key) {
  const wrap = document.createElement('div');
  wrap.className = 'city-menu';

  // The city button: opens or closes its dropdown
  const btn = document.createElement('button');
  btn.textContent = CITIES[key].name + ' ▾';
  btn.dataset.city = key;
  btn.addEventListener('click', function (e) {
    e.stopPropagation();                 // don't let the page-click below close it immediately
    const wasOpen = wrap.classList.contains('open');
    closeMenus();
    if (!wasOpen) { wrap.classList.add('open'); }

    // Clicking the city itself switches to it, so the map moves straight away
    // instead of waiting for a section to be picked. Guarded on currentCity so
    // re-opening the menu of the city you are already on does not refetch it.
    if (key !== currentCity) { showSection(key, 'about'); }
  });

  // The dropdown list
  const list = document.createElement('div');
  list.className = 'dropdown';
  SECTIONS.forEach(function (s) {
    // Only list a section this city actually has. Montréal has no trends text
    // and no season data yet, and an empty panel reads as a broken page.
    const has = s[0] === 'season'
      ? Boolean(CITIES[key].seasonDataUrl)
      : Boolean(CITIES[key][s[0]]);
    if (!has) { return; }

    const item = document.createElement('button');
    item.textContent = s[1];
    item.addEventListener('click', function () { showSection(key, s[0]); });
    list.appendChild(item);
  });

  wrap.appendChild(btn);
  wrap.appendChild(list);
  bar.appendChild(wrap);
});

// A third nav item, after the cities. Not a dropdown -- it is one page, and it has
// no data layer, so it swaps the panel and leaves the map where the reader left it.
function showResearch() {
  if (seasonView) { exitEventMode(true); }
  closeMenus();
  document.querySelectorAll('#city-bar [data-city]').forEach(function (b) {
    b.classList.remove('active');
  });
  const btn = document.getElementById('nav-research');
  if (btn) { btn.classList.add('active'); }

  document.getElementById('panel-title').textContent = RESEARCH.title;
  document.getElementById('panel-text').innerHTML = RESEARCH.html;
}

// Research is a plain button, not a dropdown: it is one page, so there is nothing
// to open. It carries no data-city, which is how showCity knows to un-highlight it.
const researchBtn = document.createElement('button');
researchBtn.id = 'nav-research';
researchBtn.type = 'button';
researchBtn.textContent = 'Research';
researchBtn.addEventListener('click', function (e) {
  e.stopPropagation();
  showResearch();
});
bar.appendChild(researchBtn);

// Clicking anywhere else on the page closes the dropdowns
document.addEventListener('click', closeMenus);

showSection('toronto', 'about');

