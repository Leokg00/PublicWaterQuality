# Public Beach Water Quality

This map shows the water quality of beaches and sampling stations in Toronto and Montreal.

**This map is for** Water quality researchers, distance swimmers, and recreational beach users.

**What you can do here:** view the water quality data for different beaches in Toronto and water sampling stations in Montreal. You can also and see historical trends in water quality and how it relates to precipitation for both cities.

## The five sentences

1. **Problem.** A water quality researcher in Toronto or Montreal might not have access to the most recent water quality data, this site shows the most updated data and the historical trends on all supervised beaches and sampling stations in Toronto and Montreal.
2. **Audience.** A water quality researcher, distance swimmer, recreational user.
3. **Core action.** Click on each beach to see the last water quality reading at supported sites, visualize how the water quality moves across the sites after heavy rain, and see the historical trends between rainfall and water quality
4. **Boundary.** The map does not pull live water quality and precipitation data yet, rather just the historical data.
5. **Data.** Open-source water quality readings from the City of Toronto and Montreal as well as Government of Canada historical precipation data.

## How to run it (if you wanted to add cities) 
* this is now available through my github under user leokg00

1. Open this folder in VS Code.
2. Run `notebooks/beach_quality.ipynb` and `montreal_quality.ipynb` top to bottom, make sure all test are passed.
3. Create your city specific notebook and add your cities data, follow the same steps from formatting a CSV into GeoJSON.
4. Right-click `site/index.html` and open with live server to see the landing page


## The layers

| Layer | File | What it does |
| --- | --- | --- |
| Data | `data/Water Quality JSON/torontowater.csv` | All E.Coli water quality data since 2007|
| Data | `data/Toronto Daily Weather` | All daily precipitation data since 2007 |
| Data | `data/Montreal QUALO/` | Fecal coliform readings and antecedent rainfall, 2012–2026 |
| Processing | `notebooks/montreal_quality.ipynb` | Concatenates both CSVs, applies the QUALO certification rule, writes two GeoJSONs |
| Processing | `notebooks/beach-quality.ipynb` | Reads CSV, drops void values, keeps most recent, makes GEOJSON |
| Structure | `site/index.html` | Defines structure of the landing page|
| Structure | `site/map.html` | Defines structure of the map and site functions|
| Presentation | `site/style.css` | Defines colours and font |
| Behaviour | `site/app.js` | Loads data, defines site features |

## Pipeline

```
data/Water Quality JSON/torontowater.csv  ->  notebooks/beach_quality.ipynb  ->  data/beaches.geojson  ->  site/app.js  ->  the map
```

The notebook drops every sample with no E. coli reading (counted in its output) and drops sampling sites whose coordinates are more than 1km from their beach's centre (also counted and printed — see Testing evidence below), before averaging each beach's remaining sites into one daily reading. A check cell then verifies the written GeoJSON has the expected feature count, stays within Toronto's bounding box, and has the expected properties, before the page ever loads it.

## Testing evidence

The outlier check in `beach_quality.ipynb` caught two mislabelled sampling sites — Sunnyside Beach site `60W` (15.6km from its beach's centre) and Gibraltar Point Beach site `GP6` (13.8km) — that would otherwise have pulled their beach's average toward a wrongly located point. Both were dropped before the beach averages were computed.

## Not in this iteration

- **A live, rainfall-based risk estimate.** Due to testing limitations (testing finished for the season) I was not able to create a predictor for how safe a beach will be using the live rainfall and water quality data. Instead, I opted to show a historical analysis showing the relationship between the two variables and how rainfall does indeed affect the water quality. I would eventuall like to add this function and play around with how it can be incorporated once the season begins again.

## Data sources

- [Toronto Beaches Water Quality](https://open.toronto.ca/dataset/toronto-beaches-water-quality/), City of Toronto Open Data, Open Government Licence – Toronto, accessed 2026-09-23. E. coli sample results by beach and sampling site, 2007–2026.
- [Historical daily precipitation](https://climate.weather.gc.ca/historical_data/search_historic_data_e.html), Environment and Climate Change Canada, Open Government Licence – Canada, accessed 2026-10-07. Station: TORONTO CITY (Climate ID 6158355), 2007–2026.
- [Qualité de l'eau en rive (QUALO) du réseau de suivi du milieu aquatique (RSMA)](https://donnees.montreal.ca/dataset/rsma-qualite-de-l-eau-en-rive-qualo), Ville de Montréal (Service de l'environnement et de la transition écologique), Creative Commons Attribution 4.0 International, accessed 2026-11-27. Fecal coliform results, water temperature and antecedent rainfall at 103 shoreline monitoring stations, 2012–2026. Two files: the current season and the 2012–2025 history, concatenated in `notebooks/montreal_quality.ipynb`.
- [2022 Environmental Assessment Report: Portrait of the Quality of Montréal's Water Bodies](https://donnees.montreal.ca/dataset/7ec7db2d-72e5-405c-a9ae-7f4269758178), Ville de Montréal, accessed 2026-11-27. Source of the QUALO certification rule (geometric mean ≤ 200 and no more than 10% of samples over 400) and the four quality labels. The notebook checks itself against this report's published figure of 60 certified stations in 2022.

# Limitations

Some limitations I've face during this project, were that Toronto and Montreal stopped publishing the public water quality for the season. Initally I wanted to create a platform that had live updates, but since there was no live testing, that was not possible. So, I changed my direction into a more research driven site looking at the historical relationships between rainfall and water quality. This proved to be meaninful and the results show that rainfall clearly does have an impact on public water quality. Another limitation was that Toronto and Montreal (and any other city) do not have identical testing methods. They test for different bacteria and at a different rate. So finding work arounds to present the results in a meaningful way became apart of my workflow.

# After the Demo

After the demo I had some ideas as to what to add to my map. Today I will add another layer to show the beaches seasonal average, and its distance to a nearest park. This second layer adds an option to users who find their beach to have unsafe water, they can go to a park. 

# 5 second answers

Partner saw that green was safe, and red was unsafe (colours made sense)

## A3 feature: [Season Summary]
For A3 I will add a season summary tab, so that my reader can visualize how rain affects water quality.
It has depth because it (computes / responds / brings in) past data and produces meaningful results that are easily interpretable.
I will know it works when someone can understand and see the results.
My edge case is starting threshold that would not provide any meaningful results.

Test 1. I input a year and water threshold.
  Expected: get a summary of that years beach season corresponding with the water threshold.
Test 2. I input a year that data is not available for.
  Expected: reads an error, tells the user to input a valid year.
Test 3. I input a unrealistic water threshold.
  Expected: Reader gets a warning indicating that that amount of water wont provide any meaningful results.

  ## Pre-flight report (Lab 7)


| Check | Result | What I did |
| --- | --- | --- |
| 1. Cold start | pass | no red lines in the console |
| 2. Read every label | Pass | check - no issues|
| 3. Ask twice | Pass | check - no issues |
| 4. The edge | Fault (now passed) | If i put a word into the places boxes for years and threshold, I revieve a NaN. To fix this I added statements to my summariseSeason function in the java script so that if a user did put in words/negative numbers it no gives them an answer in english. commit ("added error for if url is blocked, and NaN when inputing an invalid year and thresh")|
| 5. The data does not come | Fault (now passed) | I would just have a blank screen if I blocked the GeoJSON url to the site. I add a catch error to say that data is unavailable. commit ("pop up for if data is not loading")|
| 6. On a phone (size view and my phone) | fault (now passed)| Map is at the bottom of page in mobile setting. Fixed with block of css setting a threshold for the dimensions of the device. commit ("added code for mobile in css file)|
| 7. Mouse in my pocket | Pass | recgonizes buttons |
| 8. Accessibility audit | pass | 100% |

## A3 part 3

The fix I made was to add a button that directly links the user to the season summary section. Lines 33-34 in my app.js add the button within my about sections, and lines 557-557 added a listener which tells the code to open the season summary part of the site when clicked. This fix came from the testing as all of the users had trouble finding this portion of the site. 

### Before — the dropdown was the only way in
![The About panel before the fix, with no visible link to the Season Summary](screenshots/before.png)

### After — a button in the About panel
![The About panel after the fix, showing a "See how rain affects water quality" button](screenshots/after.png)

# What My Map Remembers
This addition to the map was for the user to be able to place a point of interest on the map, whether it be a new swim spot, water fowl, or other. There is also a function to add favourite beaches to a list so the user can visit them again on the browser. The data is kept within the readers browser on their device. The reader clears the data by clicking on the point and selecting remove point. I have two files that both do work, memory.js is for the point of interest that the reader adds. This works by adding the point to the browsers localStorage so it can stay past a reload. The other file, is remember.js which works by adding a "Save" button to the existing layer's popups, and then keeps a list of the saved beach_ids. So, memory.js is what the reader actually creates, and remember.js is what the reader picks. It is important to note that these `memories` are only local, and can be cleared with the browser data. This means that all the saved data that the user inputs never leaves the browser (this is a potential future improvement).

## Screenshot of site with memory
![The site with the new features for adding POIs and favouriting beaches](screenshots/Lab10.png)

## Lab 10

This week the way I moved my project forward was by finalizing the data and function of the Montreal portion of my map. The data is a little tricky and different to work with than the data I used for Toronto, it also has data for all "potential recreational spots" rather than hardcoded swim areas. I explain what the data is displaying on the site and implemented the montreal data. My next step is to add the ability to run the same season summary function as Toronto. I also will add a landing page and "what is safe?" page explaining the harms caution around water quality. Once my i've added the season summary, landing page, and what is safe page my project will be done and ready to present. 
* could not add direct season summary function for montreal, instead added historical trends *

## AI disclosure

I used Claude Code whenever consulting an AI for the entirety of this project. I chose to use the "blue" lane when doing most of my prompts. I used a lot of the code from labs and folders that were handed out on moodle and asked claude to change data so that it corresponded with my project. Most of the time I got Claude to inform me where a change is to be made and why, so I can gain some insight as to how I can manipulate the code further without the help of the tool. I did go down the "black diamond" lane for the precipitation model notebook, as I did not directly implement the findings into the website. I wanted to see what was possible and if there were correlations between the data. I also used Claude to troubleshoot any weird results I would recive from the code. For example initally my points on the map were not exactly where the beach was. I asked it how it was reciving the coordinates, then found that there were a few outliers within the data (some coordinates we multiple kms apart, when they shouldve been just meters). Then we came up with a work around which was eventually implemented in the notebook. For A3 and A4 it was a lot of the same workflow with Claude. This part of the project dealt with a lot more complex code than the MVP, so there was a lot of back and forth as to where to implement new lines. There are portions of the code that I dont understand, like the specifics behind the graphs and charts and a lot of the stylistic components to my site. Claude helped me with the dirty work of understanding the coding languages and the execution of most of the sites functions. 