/**
 * map_annotation.js
 *
 * Loads a custom polygon annotation CSV and displays those annotations on both
 * the georeferenced main Leaflet map (via @allmaps/transform) and the
 * non-georeferenced IIIF image viewer (in L.CRS.Simple space).
 *
 * Expected CSV structure (configured via APP_CONFIG.annotation_csv_url):
 *   A column named 'annotation' containing a JSON object or array of polygon
 *   objects with the shape:
 *   {
 *     id:            string,
 *     manifest_url:  string,         // IIIF info.json URL
 *     pixels:        [{x, y}, ...],  // polygon vertices in image or zoom-0 space
 *     transcription: string,         // label displayed in tooltip
 *     description:   string,
 *     category:      string,
 *     tags:          string,
 *     ref_url:       string,
 *     canvas_width:  number,
 *     canvas_height: number
 *   }
 *
 * Public API (exposed via window.map_annotation):
 *   await window.map_annotation.ready();
 *   await window.map_annotation.hasAnnotations(iiifUrl);
 *   await window.map_annotation.showAnnotation(iiifUrl, annotationUrl, section_id, item_id);
 *         window.map_annotation.hideAnnotation(section_id, item_id);
 *   await window.map_annotation.toggleAnnotation(iiifUrl, annotationUrl, section_id, item_id);
 *   await window.map_annotation.buildImageViewerLayer(iiifUrl, iiifLayer);
 *   await window.map_annotation.transformPoint(annotationUrl, [x, y]);
 *   await window.map_annotation.transformPoints(annotationUrl, [[x1, y1], ...]);
 *   await window.map_annotation.transformGeometry(annotationUrl, geojsonGeometry);
 */

import { GcpTransformer } from 'https://esm.sh/@allmaps/transform@1.0.0-beta.53';
import { parseAnnotation } from 'https://esm.sh/@allmaps/annotation@1.0.0-beta.38';

const POLYGON_STYLE = Object.freeze({
    color:       '#e6550d',
    weight:      2,
    opacity:     0.9,
    fillColor:   '#fdae6b',
    fillOpacity: 0.25
});

const TOOLTIP_OPTIONS = Object.freeze({
    permanent: false,
    direction: 'center',
    className: 'annotation-tooltip'
});

const IIIF_TILE_SIZE = 512;

class MapAnnotation {
    constructor() {
        /** @type {Map<string, object[]>} Normalised IIIF URL → polygon objects from CSV. */
        this._polygonsByUrl = new Map();

        /**
         * @type {Map<string, {transformer: GcpTransformer, imageWidth: number, imageHeight: number}|null>}
         * Allmaps annotation URL → cached transformer + image dimensions.
         */
        this._transformerCache = new Map();

        /** @type {Map<string, L.GeoJSON>} `${section_id}_${item_id}` → active Leaflet layer. */
        this._annotationLayers = new Map();

        /** @type {Map<string, string>} `${section_id}_${item_id}` → cached Allmaps annotation URL. */
        this._annotationUrls = new Map();

        /** @type {Promise<void>} Resolves once the CSV has been fetched and indexed. */
        this._ready = this._loadCsv();
    }

    // ------------------------------------------------------------------ //
    //  Private Helpers
    // ------------------------------------------------------------------ //

    /** Strips trailing `/info.json` and whitespace for consistent map keys. */
    _normalise(url) {
        return (url || '').replace(/\/info\.json\s*$/i, '').trim();
    }

    /** Returns the indexed polygon array for a given IIIF URL (or empty array). */
    _getPolygons(iiifUrl) {
        return this._polygonsByUrl.get(this._normalise(iiifUrl)) || [];
    }

    /** Builds a consistent `${section_id}_${item_id}` lookup key. */
    _layerKey(section_id, item_id) {
        return `${section_id}_${item_id}`;
    }

    /** Binds a transcription tooltip to a Leaflet layer if label text exists. */
    _bindLabelTooltip(layer, text) {
        if (text) {
            layer.bindTooltip(text, TOOLTIP_OPTIONS);
        }
    }

    /**
     * Fetches the annotation CSV and indexes polygon objects by normalised manifest_url.
     * @returns {Promise<void>}
     */
    async _loadCsv() {
        const url = APP_CONFIG?.annotation_csv_url;
        if (!url) {
            console.warn('map_annotation: APP_CONFIG.annotation_csv_url is not set.');
            return;
        }

        let csvText;
        try {
            const response = await fetch(url);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            csvText = await response.text();
        } catch (err) {
            console.error('map_annotation: failed to fetch annotation CSV:', err);
            return;
        }

        const rows = $.csv.toObjects(csvText);
        console.log(`map_annotation: CSV loaded, ${rows.length} rows`);

        for (const row of rows) {
            const csvId    = (row['id'] || '').trim();
            const annotStr = (row['annotation'] || '').trim();
            if (!annotStr) continue;

            let polygons;
            try {
                polygons = JSON.parse(annotStr);
            } catch (err) {
                console.warn(`map_annotation: could not parse annotation JSON for id "${csvId}":`, err);
                continue;
            }

            const polyList = Array.isArray(polygons) ? polygons : [polygons];
            for (const poly of polyList) {
                if (!poly?.manifest_url) continue;
                const key = this._normalise(poly.manifest_url);
                if (!this._polygonsByUrl.has(key)) {
                    this._polygonsByUrl.set(key, []);
                }
                this._polygonsByUrl.get(key).push(poly);
            }
        }

        console.log(`map_annotation: indexed polygon annotations for ${this._polygonsByUrl.size} IIIF resources.`);
    }

    /**
     * Fetches and parses an Allmaps georeference annotation and caches its GcpTransformer.
     *
     * @param {string} annotationUrl
     * @returns {Promise<{transformer: GcpTransformer, imageWidth: number, imageHeight: number}|null>}
     */
    async _fetchTransformer(annotationUrl) {
        if (!annotationUrl) return null;
        if (this._transformerCache.has(annotationUrl)) {
            return this._transformerCache.get(annotationUrl);
        }

        let result = null;
        try {
            const response = await fetch(annotationUrl);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);

            const annotation        = await response.json();
            const georeferencedMaps = parseAnnotation(annotation);

            if (georeferencedMaps.length > 0) {
                const geoMap = georeferencedMaps[0];
                result = {
                    transformer: GcpTransformer.fromGeoreferencedMap(geoMap),
                    imageWidth:  geoMap.resource.width,
                    imageHeight: geoMap.resource.height
                };
            } else {
                console.warn(`map_annotation: no georeferenced maps in annotation at "${annotationUrl}"`);
            }
        } catch (err) {
            console.warn(`map_annotation: could not fetch/parse annotation at "${annotationUrl}":`, err);
        }

        this._transformerCache.set(annotationUrl, result);
        return result;
    }

    /**
     * Ensures the CSV is loaded and retrieves the cached GcpTransformer for annotationUrl.
     *
     * @param {string} annotationUrl
     * @returns {Promise<GcpTransformer|null>}
     */
    async _getReadyTransformer(annotationUrl) {
        await this._ready;
        const entry = await this._fetchTransformer(annotationUrl);
        return entry ? entry.transformer : null;
    }

    /**
     * Converts a vertex from the leaflet-iiif annotation editor into full-resolution
     * IIIF image pixel coordinates `[x, y]` (top-left origin, x right, y down).
     *
     * @param {{x: number, y: number}} pt
     * @param {number} imageWidth
     * @param {number} imageHeight
     * @param {number} [canvasWidth]
     * @param {number} [canvasHeight]
     * @returns {[number, number]}
     */
    _toResourcePixel(pt, imageWidth, imageHeight, canvasWidth, canvasHeight) {
        const iw = imageWidth  || canvasWidth;
        const ih = imageHeight || canvasHeight;

        let rawY = pt.y;
        if (rawY < 0) {
            rawY = -rawY;
        } else if (rawY > ih) {
            rawY = rawY - ih;
        }

        const rawX    = pt.x;
        const maxZoom = Math.max(0, Math.ceil(Math.log2(Math.max(iw, ih) / IIIF_TILE_SIZE)));
        const scale   = Math.pow(2, maxZoom);

        return (rawX <= IIIF_TILE_SIZE && rawY <= IIIF_TILE_SIZE)
            ? [rawX * scale, rawY * scale]
            : [rawX, rawY];
    }

    /**
     * Maps all valid polygons for iiifUrl into full-resolution image pixel rings
     * paired with their source metadata.
     *
     * @param {string} iiifUrl
     * @param {number} fallbackWidth
     * @param {number} fallbackHeight
     * @returns {Array<{poly: object, pixelRing: Array<[number, number]>}>}
     */
    _extractResourcePolygons(iiifUrl, fallbackWidth, fallbackHeight) {
        return this._getPolygons(iiifUrl)
            .filter(poly => Array.isArray(poly.pixels) && poly.pixels.length >= 3)
            .map(poly => ({
                poly,
                pixelRing: poly.pixels.map(pt =>
                    this._toResourcePixel(
                        pt,
                        fallbackWidth,
                        fallbackHeight,
                        poly.canvas_width,
                        poly.canvas_height
                    )
                )
            }));
    }

    /**
     * Builds an SVG string in full-resolution image pixel space from extracted polygons.
     * Uses `<polygon>` elements with explicit coordinates as required by Allmaps.
     *
     * @param {Array<{poly: object, pixelRing: Array<[number, number]>}>} items
     * @param {number} imageWidth
     * @param {number} imageHeight
     * @returns {string}
     */
    _buildSvgString(items, imageWidth, imageHeight) {
        const polygonsXml = items
            .map(({ pixelRing }) => {
                const pointsAttr = pixelRing.map(([x, y]) => `${x},${y}`).join(' ');
                return `<polygon points="${pointsAttr}" />`;
            })
            .join('\n');

        return `<svg viewBox="0 0 ${imageWidth} ${imageHeight}" xmlns="http://www.w3.org/2000/svg">\n${polygonsXml}\n</svg>`;
    }

    /**
     * Builds a georeferenced GeoJSON FeatureCollection for iiifUrl by converting
     * pixel polygons to SVG and transforming them via Allmaps.
     *
     * @param {string} iiifUrl
     * @param {GcpTransformer} transformer
     * @param {number} imageWidth
     * @param {number} imageHeight
     * @returns {object|null}
     */
    _buildGeoJson(iiifUrl, transformer, imageWidth, imageHeight) {
        const items = this._extractResourcePolygons(iiifUrl, imageWidth, imageHeight);
        if (!items.length) return null;

        try {
            const svgString = this._buildSvgString(items, imageWidth, imageHeight);
            const geojson   = GcpTransformer.transformSvgStringToGeojsonFeatureCollection(
                transformer,
                svgString
            );

            // Re-attach CSV metadata properties to each transformed GeoJSON feature
            geojson.features.forEach((feature, idx) => {
                const poly = items[idx]?.poly;
                if (!poly) return;

                feature.properties = {
                    type:          'annotation',
                    transcription: poly.transcription || '',
                    description:   poly.description  || '',
                    category:      poly.category     || '',
                    tags:          poly.tags         || '',
                    ref_url:       poly.ref_url      || '',
                    annotation_id: poly.id           || ''
                };
            });

            return geojson.features.length ? geojson : null;
        } catch (err) {
            console.warn(`map_annotation: failed to transform SVG annotations for "${iiifUrl}":`, err);
            return null;
        }
    }

    // ------------------------------------------------------------------ //
    //  Georeferenced Main Map Overlay API
    // ------------------------------------------------------------------ //

    /**
     * Projects and draws the polygon annotations for iiifUrl onto the main Leaflet map.
     *
     * @param {string} iiifUrl
     * @param {string} annotationUrl
     * @param {string|number} section_id
     * @param {string} item_id
     * @returns {Promise<void>}
     */
    async showAnnotation(iiifUrl, annotationUrl, section_id, item_id) {
        await this._ready;
        if (!iiifUrl || !annotationUrl) {
            console.warn('map_annotation.showAnnotation: missing iiifUrl or annotationUrl');
            return;
        }

        const layerKey = this._layerKey(section_id, item_id);
        this._annotationUrls.set(layerKey, annotationUrl);
        if (this._annotationLayers.has(layerKey)) return;

        if (!this._getPolygons(iiifUrl).length) return;

        const result = await this._fetchTransformer(annotationUrl);
        if (!result) return;

        const geojson = this._buildGeoJson(
            iiifUrl,
            result.transformer,
            result.imageWidth,
            result.imageHeight
        );
        if (!geojson) return;

        const leafletLayer = L.geoJSON(geojson, {
            style: POLYGON_STYLE,
            onEachFeature: (feature, layer) => {
                this._bindLabelTooltip(layer, feature.properties.transcription);
            }
        });

        leafletLayer.addTo(map_manager.map);
        leafletLayer.bringToFront();
        this._annotationLayers.set(layerKey, leafletLayer);
        $(`.item_${layerKey}_annotation_but`).addClass('active');
    }

    /**
     * Removes the annotation layer for `(section_id, item_id)` from the main map.
     *
     * @param {string|number} section_id
     * @param {string} item_id
     */
    hideAnnotation(section_id, item_id) {
        const layerKey     = this._layerKey(section_id, item_id);
        const leafletLayer = this._annotationLayers.get(layerKey);
        if (!leafletLayer) return;

        map_manager.map.removeLayer(leafletLayer);
        this._annotationLayers.delete(layerKey);
        $(`.item_${layerKey}_annotation_but`).removeClass('active');
    }

    /**
     * Toggles the georeferenced annotation layer on or off.
     * Supports both 4-arg `(iiifUrl, annotationUrl, section_id, item_id)`
     * and 3-arg `(iiifUrl, section_id, item_id)` calls.
     *
     * @param {string} iiifUrl
     * @param {string} annotationUrlOrSectionId
     * @param {string|number} section_id
     * @param {string} [item_id]
     * @returns {Promise<void>}
     */
    async toggleAnnotation(iiifUrl, annotationUrlOrSectionId, section_id, item_id) {
        await this._ready;

        if (!this._getPolygons(iiifUrl).length) {
            const editorUrl = `https://geospatialcentroid.github.io/map_annotation/?url=${encodeURIComponent(iiifUrl)}`;
            window.open(editorUrl, '_blank', 'noopener');
            return;
        }

        let annotationUrl = annotationUrlOrSectionId;
        if (item_id === undefined) {
            item_id       = section_id;
            section_id    = annotationUrlOrSectionId;
            annotationUrl = this._annotationUrls.get(this._layerKey(section_id, item_id));
        }

        if (this._annotationLayers.has(this._layerKey(section_id, item_id))) {
            this.hideAnnotation(section_id, item_id);
        } else {
            await this.showAnnotation(iiifUrl, annotationUrl, section_id, item_id);
        }
    }

    // ------------------------------------------------------------------ //
    //  Non-Georeferenced Image Viewer API
    // ------------------------------------------------------------------ //

    /**
     * Returns true if the CSV contains at least one polygon annotation for iiifUrl.
     *
     * @param {string} iiifUrl
     * @returns {Promise<boolean>}
     */
    async hasAnnotations(iiifUrl) {
        await this._ready;
        return this._getPolygons(iiifUrl).length > 0;
    }

    /**
     * Builds an L.LayerGroup of polygons and tooltips in L.CRS.Simple space
     * for the non-georeferenced leaflet-iiif viewer.
     *
     * @param {string} iiifUrl
     * @param {L.TileLayer.Iiif} iiifLayer
     * @returns {Promise<L.LayerGroup|null>}
     */
    async buildImageViewerLayer(iiifUrl, iiifLayer) {
        await this._ready;
        const rawPolys = this._getPolygons(iiifUrl);
        if (!rawPolys.length) return null;

        const maxZoom = iiifLayer?.maxNativeZoom ?? 0;
        const imgSize = iiifLayer?._imageSizes?.[maxZoom];
        const iw      = imgSize?.x || rawPolys[0].canvas_width;
        const ih      = imgSize?.y || rawPolys[0].canvas_height;
        const map     = iiifLayer?._map;
        const zoomPow = Math.pow(2, maxZoom);

        const group = L.layerGroup();

        for (const { poly, pixelRing } of this._extractResourcePolygons(iiifUrl, iw, ih)) {
            const latlngs = pixelRing.map(([rx, ry]) =>
                map ? map.unproject([rx, ry], maxZoom) : L.latLng(-ry / zoomPow, rx / zoomPow)
            );

            const leafletPoly = L.polygon(latlngs, POLYGON_STYLE);
            this._bindLabelTooltip(leafletPoly, poly.transcription);
            leafletPoly.addTo(group);
        }

        return group.getLayers().length ? group : null;
    }

    // ------------------------------------------------------------------ //
    //  Coordinate Transform API
    // ------------------------------------------------------------------ //

    /** @returns {Promise<void>} */
    async ready() {
        return this._ready;
    }

    /**
     * Transforms a single `[x, y]` resource pixel coordinate to `[lon, lat]`.
     * @param {string} annotationUrl
     * @param {[number, number]} resourcePoint
     * @returns {Promise<[number, number]|null>}
     */
    async transformPoint(annotationUrl, resourcePoint) {
        const t = await this._getReadyTransformer(annotationUrl);
        return t ? t.transformToGeo(resourcePoint) : null;
    }

    /**
     * Transforms an array of `[x, y]` resource pixel coordinates to `[[lon, lat], ...]`.
     * @param {string} annotationUrl
     * @param {Array<[number, number]>} resourcePoints
     * @returns {Promise<Array<[number, number]>|null>}
     */
    async transformPoints(annotationUrl, resourcePoints) {
        const t = await this._getReadyTransformer(annotationUrl);
        return t ? t.transformToGeo(resourcePoints, { isMultiGeometry: true }) : null;
    }

    /**
     * Transforms a GeoJSON geometry object from resource pixel space to geographic coordinates.
     * @param {string} annotationUrl
     * @param {object} geometry
     * @returns {Promise<object|null>}
     */
    async transformGeometry(annotationUrl, geometry) {
        const t = await this._getReadyTransformer(annotationUrl);
        if (!t) return null;

        const { type, coordinates: c } = geometry;
        switch (type) {
            case 'Point':           return { type, coordinates: t.transformToGeo(c) };
            case 'MultiPoint':      return { type, coordinates: t.transformToGeo(c, { isMultiGeometry: true }) };
            case 'LineString':      return { type, coordinates: t.transformToGeo(c) };
            case 'MultiLineString': return { type, coordinates: c.map(l => t.transformToGeo(l)) };
            case 'Polygon':         return { type, coordinates: c.map(r => t.transformToGeo(r)) };
            case 'MultiPolygon':    return { type, coordinates: c.map(p => p.map(r => t.transformToGeo(r))) };
            default:
                console.warn(`map_annotation.transformGeometry: unsupported type "${type}"`);
                return null;
        }
    }
}

// Assign singleton to window for access from non-module scripts.
window.map_annotation = new MapAnnotation();