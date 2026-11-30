/*
 * Leaflet-IIIF 3.0.0
 * IIIF Viewer for Leaflet
 * by Jack Reed, @mejackreed
 *
 * Hardened build with guards against:
 *  - Layer removal or switching while info.json is still fetching
 *  - GridLayer._updateLevels crashing when negative minZoom levels are added after initial mount
 *  - Out-of-range _imageSizes indexing when map size is 0 or info.json fails
 *  - Restoring undefined _prev_map_layersMinZoom during onRemove
 */

L.TileLayer.Iiif = L.TileLayer.extend({
  options: {
    continuousWorld: true,
    tileSize: 256,
    updateWhenIdle: true,
    tileFormat: 'jpg',
    fitBounds: true,
    setMaxBounds: false
  },

  initialize: function(url, options) {
    options = typeof options !== 'undefined' ? options : {};

    // Track whether the caller explicitly supplied maxZoom, tileSize, or quality
    // so _getInfo() and _setQuality() do not overwrite intentional overrides.
    if (options.maxZoom) {
      this._customMaxZoom = true;
    }

    if (options.tileSize) {
      this._explicitTileSize = true;
    }

    if (options.quality) {
      this._explicitQuality = true;
    }

    options = L.setOptions(this, options);
    this._infoPromise = null;
    this._infoUrl = url;
    this._baseUrl = this._templateUrl();
    this._getInfo();
  },

  getTileUrl: function(coords) {
    var _this = this,
      x = coords.x,
      y = coords.y,
      zoom = _this._getZoomForUrl(),
      scale = Math.pow(2, _this.maxNativeZoom - zoom),
      tileBaseSize = _this.options.tileSize * scale,
      minx = x * tileBaseSize,
      miny = y * tileBaseSize,
      maxx = Math.min(minx + tileBaseSize, _this.x),
      maxy = Math.min(miny + tileBaseSize, _this.y);

    var xDiff = maxx - minx;
    var yDiff = maxy - miny;

    // IIIF Image API 2.0 size parameter: "{width},"
    var size = Math.ceil(xDiff / scale) + ',';
    if (_this.type === 'ImageService3') {
      // IIIF Image API 3.0 requires both dimensions: "{width},{height}"
      size = size + Math.ceil(yDiff / scale);
    }

    return L.Util.template(this._baseUrl, L.extend({
      format: _this.options.tileFormat,
      quality: _this.quality,
      region: [minx, miny, xDiff, yDiff].join(','),
      rotation: 0,
      size: size
    }, this.options));
  },

  onAdd: function(map) {
    var _this = this;

    // Defer mounting until info.json finishes loading and building _imageSizes.
    Promise.all([_this._infoPromise]).then(function() {
      // Abort if the layer was removed while info.json was in flight,
      // or if info.json failed to fetch/parse and left _imageSizes empty.
      if (!_this._map || !_this._imageSizes || _this._imageSizes.length === 0) {
        return;
      }

      // Recalculate container dimensions in case the viewer panel/modal just opened.
      _this._map.invalidateSize(false);

      // Preserve original unscaled image sizes so onRemove can restore them cleanly.
      _this._imageSizesOriginal = _this._imageSizes.slice(0);

      // Compute negative zoom levels BEFORE calling L.TileLayer.prototype.onAdd
      // so Leaflet's GridLayer initializes _levels with the final minZoom in place.
      var smallestImage = _this._imageSizes[0];
      var mapSize = _this._map.getSize();
      var newMinZoom = 0;

      if (smallestImage && mapSize.x > 0 && mapSize.y > 0) {
        for (var i = 1; i <= 5; i++) {
          if (smallestImage.x > mapSize.x || smallestImage.y > mapSize.y) {
            smallestImage = smallestImage.divideBy(2);
            _this._imageSizes.unshift(smallestImage);
            newMinZoom = -i;
          } else {
            break;
          }
        }
      }

      _this.options.minZoom = newMinZoom;
      _this.options.minNativeZoom = newMinZoom;

      // Save the map's previous min zoom only if defined so onRemove never sets undefined.
      if (typeof _this._map._layersMinZoom !== 'undefined') {
        _this._prev_map_layersMinZoom = _this._map._layersMinZoom;
      }
      _this._map._layersMinZoom = newMinZoom;

      if (typeof _this.maxZoom !== 'undefined') {
        map._layersMaxZoom = _this.maxZoom;
      }

      // Mount the underlying TileLayer onto the map.
      L.TileLayer.prototype.onAdd.call(_this, map);

      if (_this.options.fitBounds) {
        _this._fitBounds();
      }

      if (_this.options.setMaxBounds) {
        _this._setMaxBounds();
      }

      // Adjust DOM tile dimensions for non-256px edge/custom IIIF tiles.
      _this.on('tileload', function(tile) {
        var img = tile && tile.tile;
        if (!img) return;

        var height = img.naturalHeight,
          width = img.naturalWidth;

        if (height === 256 && width === 256) return;

        img.style.width = width + 'px';
        img.style.height = height + 'px';
      });
    })
    .catch(function(err) {
      console.error('Leaflet-IIIF onAdd error:', err);
    });
  },

  onRemove: function(map) {
    var _this = this;

    // Only restore _layersMinZoom if a valid previous value was captured.
    if (typeof _this._prev_map_layersMinZoom !== 'undefined') {
      map._layersMinZoom = _this._prev_map_layersMinZoom;
    }

    // Restore unshifted _imageSizes if available.
    if (_this._imageSizesOriginal && _this._imageSizesOriginal.length > 0) {
      _this._imageSizes = _this._imageSizesOriginal.slice(0);
    }

    if (_this.options.setMaxBounds) {
      map.setMaxBounds(null);
    }

    // Guard L.TileLayer.prototype.onRemove in case this layer was never fully added.
    if (_this._map) {
      L.TileLayer.prototype.onRemove.call(_this, map);
    }
  },

  _fitBounds: function() {
    var _this = this;
    if (!_this._map || !_this._imageSizes || _this._imageSizes.length === 0) {
      return;
    }

    var mapSize = _this._map.getSize();
    if (mapSize.x <= 0 || mapSize.y <= 0) {
      return;
    }

    // Clamp the calculated zoom index to valid _imageSizes bounds to prevent
    // undefined point access in GridLayer._updateLevels.
    var initialZoom = _this._getInitialZoom(mapSize);
    var offset = _this._imageSizes.length - 1 - (_this.options.maxNativeZoom || 0);
    var clampedIdx = Math.max(0, Math.min(_this._imageSizes.length - 1, initialZoom + offset));
    var imageSize = _this._imageSizes[clampedIdx];
    if (!imageSize) {
      return;
    }

    var sw = _this._map.options.crs.pointToLatLng(L.point(0, imageSize.y), initialZoom);
    var ne = _this._map.options.crs.pointToLatLng(L.point(imageSize.x, 0), initialZoom);
    var bounds = L.latLngBounds(sw, ne);

    if (bounds.isValid()) {
      _this._map.fitBounds(bounds, true);
    }
  },

  _setMaxBounds: function() {
    var _this = this;
    if (!_this._map || !_this._imageSizes || _this._imageSizes.length === 0) {
      return;
    }

    var mapSize = _this._map.getSize();
    if (mapSize.x <= 0 || mapSize.y <= 0) {
      return;
    }

    var initialZoom = _this._getInitialZoom(mapSize);
    var clampedIdx = Math.max(0, Math.min(_this._imageSizes.length - 1, initialZoom));
    var imageSize = _this._imageSizes[clampedIdx];
    if (!imageSize) {
      return;
    }

    var sw = _this._map.options.crs.pointToLatLng(L.point(0, imageSize.y), initialZoom);
    var ne = _this._map.options.crs.pointToLatLng(L.point(imageSize.x, 0), initialZoom);
    var bounds = L.latLngBounds(sw, ne);

    if (bounds.isValid()) {
      _this._map.setMaxBounds(bounds, true);
    }
  },

  _getInfo: function() {
    var _this = this;

    // Keep JSON parsing and pyramid calculation in a single promise chain
    // without swallowing errors into a resolved undefined payload.
    _this._infoPromise = fetch(_this._infoUrl)
      .then(function(response) {
        if (!response.ok) {
          throw new Error('IIIF info.json request failed with status ' + response.status);
        }
        return response.json();
      })
      .then(function(data) {
        if (!data || typeof data.width !== 'number' || typeof data.height !== 'number') {
          throw new Error('Invalid IIIF info.json payload: missing width or height');
        }

        _this.y = data.height;
        _this.x = data.width;

        var tierSizes = [],
          imageSizes = [],
          scale,
          width_,
          height_,
          tilesX_,
          tilesY_;

        if (Array.isArray(data.profile)) {
          _this.profile = data.profile[0];
        } else {
          _this.profile = data.profile;
        }
        _this.type = data.type;

        _this._setQuality();

        // Determine preferred tile size if not explicitly passed in options.
        if (!_this._explicitTileSize) {
          _this.options.tileSize = 256;
          if (Array.isArray(data.tiles) && data.tiles.length > 0 && data.tiles[0].width) {
            // IIIF Image API 2.0 / 3.0 tiles array
            _this.options.tileSize = data.tiles[0].width;
          } else if (data.tile_width) {
            // IIIF Image API 1.1
            _this.options.tileSize = data.tile_width;
          }
        }

        function ceilLog2(x) {
          return Math.ceil(Math.log(x) / Math.LN2);
        }

        // Calculate maximum native zoom tier based on image dimensions vs. tile size.
        _this.maxNativeZoom = Math.max(
          ceilLog2(_this.x / _this.options.tileSize),
          ceilLog2(_this.y / _this.options.tileSize),
          0
        );
        _this.options.maxNativeZoom = _this.maxNativeZoom;

        if (_this._customMaxZoom && _this.options.maxZoom > _this.maxNativeZoom) {
          _this.maxZoom = _this.options.maxZoom;
        } else {
          _this.maxZoom = _this.maxNativeZoom;
        }

        for (var i = 0; i <= _this.maxZoom; i++) {
          scale = Math.pow(2, _this.maxNativeZoom - i);
          width_ = Math.ceil(_this.x / scale);
          height_ = Math.ceil(_this.y / scale);
          tilesX_ = Math.ceil(width_ / _this.options.tileSize);
          tilesY_ = Math.ceil(height_ / _this.options.tileSize);
          tierSizes.push([tilesX_, tilesY_]);
          imageSizes.push(L.point(width_, height_));
        }

        _this._tierSizes = tierSizes;
        _this._imageSizes = imageSizes;
      })
      .catch(function(err) {
        console.error('Leaflet-IIIF _getInfo error:', err);
      });
  },

  _setQuality: function() {
    var _this = this;
    var profileToCheck = _this.profile;

    if (_this._explicitQuality) {
      return;
    }

    if (typeof profileToCheck === 'object' && profileToCheck !== null) {
      profileToCheck = profileToCheck['@id'];
    }

    switch (true) {
      case /^http:\/\/library\.stanford\.edu\/iiif\/image-api\/1\.1\/compliance\.html.*$/.test(String(profileToCheck)):
        _this.options.quality = 'native';
        break;
      default:
        _this.options.quality = 'default';
        break;
    }
  },

  _infoToBaseUrl: function() {
    return this._infoUrl.replace('info.json', '');
  },

  _templateUrl: function() {
    return this._infoToBaseUrl() + '{region}/{size}/{rotation}/{quality}.{format}';
  },

  _isValidTile: function(coords) {
    var _this = this;
    if (!_this._tierSizes) {
      return false;
    }

    var zoom = _this._getZoomForUrl();
    var sizes = _this._tierSizes[zoom];
    var x = coords.x;
    var y = coords.y;

    if (zoom < 0 && x >= 0 && y >= 0) {
      return true;
    }

    if (!sizes) {
      return false;
    }

    if (x < 0 || sizes[0] <= x || y < 0 || sizes[1] <= y) {
      return false;
    }

    return true;
  },

  _tileShouldBeLoaded: function(coords) {
    return this._isValidTile(coords);
  },

  _getInitialZoom: function(mapSize) {
    var _this = this;
    var tolerance = 0.8;
    var imageSize;

    if (!_this._imageSizes || _this._imageSizes.length === 0) {
      return 0;
    }

    var offset = _this._imageSizes.length - 1 - (_this.options.maxNativeZoom || 0);
    for (var i = _this._imageSizes.length - 1; i >= 0; i--) {
      imageSize = _this._imageSizes[i];
      if (imageSize.x * tolerance < mapSize.x && imageSize.y * tolerance < mapSize.y) {
        return i - offset;
      }
    }

    // Clamp fallback zoom to available negative zoom range rather than hardcoding 2.
    return Math.min(0, _this.options.minZoom || 0);
  }
});

L.tileLayer.iiif = function(url, options) {
  return new L.TileLayer.Iiif(url, options);
};