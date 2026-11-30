# Acknowledgements and third-party licences

The ACEEZ Zone Simulator is built on open-source software and open data. We thank the people and organisations below. Each component keeps its own licence; our MIT licence covers only our own code.

## Software

| Component | Used for | Author / owner | Licence | Source |
| --- | --- | --- | --- | --- |
| deck.gl 9.1.14 | 3D map layers: land, zone, residents, SMEs, arcs, flights | vis.gl contributors (OpenJS Foundation) | MIT | [github.com/visgl/deck.gl](https://github.com/visgl/deck.gl) |
| Apache ECharts 5.6.0 | Charts in the side panels and Validation tab | The Apache Software Foundation | Apache License 2.0 | [github.com/apache/echarts](https://github.com/apache/echarts) |

Both libraries are included unmodified in `vendor/`, and their licence and notice files are in `vendor/licenses/`. Apache ECharts notice: *"Apache ECharts. Copyright 2017-2024 The Apache Software Foundation. This product includes software developed at The Apache Software Foundation (https://www.apache.org/)."*

## Data

| Dataset | Used for | Author / owner | Licence | Source |
| --- | --- | --- | --- | --- |
| OurAirports | Airport names, codes, locations and runway positions (`airports.json`) | David Megginson and OurAirports contributors | Public domain | [ourairports.com/data](https://ourairports.com/data/) · [github.com/davidmegginson/ourairports-data](https://github.com/davidmegginson/ourairports-data) |
| Natural Earth (1:10m and 1:50m) | Coastlines, roads, urban areas and place names worldwide (`tiles/`, `land_world.json`) | Natural Earth, supported by NACIS | Public domain | [naturalearthdata.com](https://www.naturalearthdata.com/) · [github.com/nvkelso/natural-earth-vector](https://github.com/nvkelso/natural-earth-vector) |
| geoBoundaries (gbOpen, Malaysia ADM0) | High-resolution Malaysian coastline, merged into `tiles/` | William & Mary geoLab | Open licence; see the geoBoundaries metadata for Malaysia | [geoboundaries.org](https://www.geoboundaries.org/) · [github.com/wmgeolab/geoBoundaries](https://github.com/wmgeolab/geoBoundaries) |

geoBoundaries asks users to cite: Runfola, D. et al. (2020). geoBoundaries: A global database of political administrative boundaries. *PLoS ONE, 15*(4), e0231866. https://doi.org/10.1371/journal.pone.0231866

The map data were simplified and cut into tiles by `tools/build_data.py`; we made no other changes to their content. Resident homes, SME locations, buildings and flights shown on the map are generated for illustration and are not part of these datasets.

## Fonts

Loaded from Google Fonts at run time, not stored in this repository:

| Font | Designer | Licence |
| --- | --- | --- |
| IBM Plex Mono, IBM Plex Sans Condensed | Mike Abbink and Bold Monday, for IBM | SIL Open Font License 1.1 |
| Chakra Petch | Cadson Demak | SIL Open Font License 1.1 |

## Evidence behind the model

The model's targets and assumptions draw on published sources, cited in full in the project report: Malaysia Airports Holdings Berhad (2026), The Star (2026), Bernama (2026), the Department of Statistics Malaysia (2025a, 2025b), OECD (2024), Appold (2015), ACI-NA (2020), Ismail et al. (2019), Hashim et al. (2020), Ariffin et al. (2017), Carayannis & Campbell (2010) and the European Commission's TRL scale (2014).

## Development

The simulator, its data pipeline and its tests were developed by the team with the help of Claude, an AI assistant made by Anthropic.
