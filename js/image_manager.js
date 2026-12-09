class Image_Manager {
    constructor(properties) {
        // track image_layer
        this.image_layer;
        this.current_iiif_url = null;
        this.annotation_layer = null;
        this.annotations_visible = false;
    }

    // allow iiif images to show in same window
    init() {
        this.image_map = L.map('image_map', {
            center: [0, 0],
            zoom: 1,
            minZoom: -10,
            maxZoom: 10,
            crs: L.CRS.Simple,
            rotate: true,
        });

        this.image_map._resetView(this.image_map.getCenter(), this.image_map.getZoom());
        this.add_close_control();

        // Existing keyboard accessibility handling...
        $(".leaflet-close-but").attr("tabindex", "0");
        $(document).on('keydown', '.leaflet-close-but', function(e) {
            if (e.which === 13 || e.which === 32) {
                $(this).click();
                e.preventDefault();
            }
        });

        // Handle clicking "Georeference on Main Map"
        var $this = this;
        $(document).on('click', '.georeference_link', function(e) {
            e.preventDefault();
            var imgUrl = $(this).data('img');
            var itemId = $(this).data('id');

            if (!imgUrl) return;

            if (!/\.(png|jpe?g)$/i.test(imgUrl)) {
                window.open(imgUrl, '_blank');
                return;
            }

            // REMOVE PREVIOUS LAYER ---
            if (map_manager.layers && map_manager.layers.length > 0) {
                map_manager.layers = map_manager.layers.filter(function(layerItem) {
                    if (layerItem.type === "distortableImageOverlay") {
                        if (map_manager.map.hasLayer(layerItem.layer_obj)) {
                            map_manager.map.removeLayer(layerItem.layer_obj);
                        }
                        return false;
                    }
                    return true;
                });
            }

            // --- SHOW LOADING INDICATOR ---
            var mapContainer = $(map_manager.map.getContainer());
            $('#georef-loader').remove();

            var $loader = $('<div id="georef-loader" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); z-index: 10000; background: rgba(255,255,255,0.9); padding: 10px 20px; border-radius: 4px; box-shadow: 0 2px 5px rgba(0,0,0,0.3); font-weight: bold;">Loading Image...</div>');
            mapContainer.append($loader);

            var center = map_manager.map.getCenter();
            var currentZoom = map_manager.map.getZoom();
            var offset = 0.02 / Math.pow(2, currentZoom - 10);

            var estimatedCorners = [
                L.latLng(center.lat + offset, center.lng - offset),
                L.latLng(center.lat + offset, center.lng + offset),
                L.latLng(center.lat - offset, center.lng - offset),
                L.latLng(center.lat - offset, center.lng + offset)
            ];

            var activeTools = [
                L.DragAction, L.ScaleAction, L.DistortAction,
                L.RotateAction, L.FreeRotateAction, L.LockAction,
                L.OpacityAction, L.BorderAction,
                L.DeleteAction, L.CopyCornersAction
            ];

            var mainDistortableLayer = L.distortableImageOverlay(imgUrl, {
                corners: estimatedCorners,
                editable: true,
                selected: true,
                mode: "distort",
                actions: activeTools,
                id: itemId
            });

            mainDistortableLayer.on('load', function() {
                $('#georef-loader').remove();
            });

            mainDistortableLayer.on('error', function() {
                $('#georef-loader').text('Error loading image.');
                setTimeout(function() { $('#georef-loader').remove(); }, 3000);
            });

            mainDistortableLayer.addTo(map_manager.map);

            if (map_manager.layers) {
                map_manager.layers.push({
                    type: "distortableImageOverlay",
                    id: "georef_session_" + Date.now(),
                    url: imgUrl,
                    layer_obj: mainDistortableLayer
                });
            }

            $("#image_map").hide();
            $("#image_map").width("0");

            if (typeof update_map_size === "function") {
                update_map_size();
            } else if (typeof $this.update_map_size === "function") {
                $this.update_map_size();
            }
        });

        this.add_load_control();

        // Add resize control...
        $("#image_map").resizable({
            handles: "e, w",
            resize: function(event, ui) {
                if (typeof update_map_size === "function") { update_map_size(); }
            }
        });

        this.degrees = 0;

        var rotateControl = new L.Control.Rotate_Button();
        rotateControl.addTo(this.image_map);

        var annotControl = new L.Control.Annotation_Button();
        annotControl.addTo(this.image_map);
        $(".image_annotation_control").hide();
    }

    add_close_control() {
        var $this = this;
        L.Control.save_but = L.Control.extend({
            onAdd: function(map) {
                this._container = L.DomUtil.create('div', '');
                this._container.classList.add('leaflet-close-but');
                L.DomEvent.disableClickPropagation(this._container);
                L.DomEvent.on(this._container, 'click', function() {
                    $this.clear_annotations();
                    $("#image_map").hide();
                    $("#image_map").width("0");
                    update_map_size();
                }, this);
                return this._container;
            }
        });
        L.control.save_but = function(opts) {
            return new L.Control.save_but(opts);
        };

        L.control.save_but({ position: 'topright' }).addTo(this.image_map);
    }

    add_load_control() {
        var $this = this;
        L.Control.load_control = L.Control.extend({
            onAdd: function(map) {
                this._container = L.DomUtil.create('div', '');
                this._container.classList.add('leaflet-spinner');
                this._container.classList.add('spinner-border');
                this._container.classList.add('spinner-border-sm');

                L.DomEvent.disableClickPropagation(this._container);
                this._defaultCursor = this._map._container.style.cursor;
                return this._container;
            }
        });
        L.control.load_control = function(opts) {
            return new L.Control.load_control(opts);
        };
        L.control.load_control({ position: 'bottomleft' }).addTo(this.image_map);
    }

    update_map_size() {
        map_manager.map.invalidateSize(true);
        this.image_map.invalidateSize(true);
    }

    clear_annotations() {
        if (this.annotation_layer && this.image_map) {
            try {
                this.image_map.removeLayer(this.annotation_layer);
            } catch (e) {
                console.log("Error removing image annotation layer:", e);
            }
        }
        this.annotation_layer = null;
        this.annotations_visible = false;
        $(".image_annotation_control a").removeClass("active").css({ "background-color": "", "color": "" });
    }

    async toggle_annotations(forceShow = null) {
        if (!this.current_iiif_url || !window.map_annotation) return;

        const shouldShow = forceShow !== null ? forceShow : !this.annotations_visible;

        if (!shouldShow) {
            this.clear_annotations();
            return;
        }

        // Build or reuse the L.LayerGroup for the non-georeferenced L.CRS.Simple viewer
        if (!this.annotation_layer) {
            this.annotation_layer = await window.map_annotation.buildImageViewerLayer(
                this.current_iiif_url,
                this.image_layer
            );
        }

        if (this.annotation_layer) {
            this.annotation_layer.addTo(this.image_map);
            this.annotations_visible = true;
            $(".image_annotation_control a")
                .addClass("active")
                .css({ "background-color": "#e6550d", "color": "#ffffff" });
        }
    }

    show_image(img, attribution, info_page, layer_id, georeference_link) {
        console.log("Loading image asset:", img, georeference_link);
        if (georeference_link == '') {
            georeference_link = img;
        }

        var $this = this;
        // 1. Reveal the viewer container and show the loading spinner IMMEDIATELY
        $("#image_map").width("75%");
        $("#image_map").show();
        $(".leaflet-spinner").show();

        // 2. Wipe out old image layers AND old annotations
        this.clear_annotations();
        this.current_iiif_url = null;
        this.image_layer = null;
        $(".image_annotation_control").hide();

        if (!$this.image_layers) { $this.image_layers = []; }
        for (var i in $this.image_layers) {
            try {
                $this.image_map.removeLayer($this.image_layers[i]);
            } catch (e) {
                console.log("Attempting removeLayer error:", e);
            }
        }
        $this.image_layers = [];

        // 3. Force Leaflet to recognize its updated 75% wide layout space
        if (typeof update_map_size === "function") {
            update_map_size();
        } else {
            $this.update_map_size();
        }
        $this.image_map.invalidateSize(true);

        const finalizeAttribution = function() {
            $this.image_map.attributionControl._attributions = {};

            const annotateUrl = "https://geospatialcentroid.github.io/map_annotation/?url=" + img;

            $this.image_map.attributionControl.addAttribution(
                "<a href=\"" + info_page + "\" target=\"_new\">" + attribution + "</a> | " +
                "<a class=\"georeference_link\" href=\"javascript:void(0);\" data-img=\"" + georeference_link + "\" data-id=\"" + layer_id + "\">" + LANG.IMAGE.GEOREFERENCE + "</a> | " +
                "<a href=\"" + annotateUrl + "\" target=\"_blank\" rel=\"noopener\">Annotate Image</a>"
            );
        };

        // 4. Branch off depending on file type
        if (/\.(png|jpe?g)$/i.test(img)) {
            var tempImg = new Image();
            tempImg.onload = function() {
                var bounds = [[0, 0], [this.height, this.width]];
                var imgLayer = L.imageOverlay(img, bounds);

                imgLayer.addTo($this.image_map);
                $this.image_layers.push(imgLayer);
                $this.image_layer = imgLayer;

                $this.image_map.options.minZoom = -10;
                $this.image_map.options.maxZoom = 10;
                $this.image_map.fitBounds(bounds);

                finalizeAttribution();
                $(".leaflet-spinner").hide();
            };
            tempImg.src = img;

        } else {
            // IIIF Manifest Workflow
            var iiifLayer = L["tileLayer"]["iiif"](img);
            iiifLayer.addTo($this.image_map);
            $this.image_layers.push(iiifLayer);
            $this.image_layer = iiifLayer;
            $this.current_iiif_url = img;

            finalizeAttribution();

            // Show the existing spinner whenever new tiles start loading (initial load, pan, or zoom)
            iiifLayer.on('loading', function() {
                $(".leaflet-spinner").stop(true, true).fadeIn(150);
            });

            // Hide the spinner once all visible tiles finish loading
            iiifLayer.on('load', function() {
                $(".leaflet-spinner").stop(true, true).fadeOut(200);
            });

            // Initial load only: fit bounds and enable annotations if available
            iiifLayer.once('load', async function() {
                if (this.options.maxBounds) {
                    $this.image_map.fitBounds(this.options.maxBounds);
                }

                if (window.map_annotation && await window.map_annotation.hasAnnotations(img)) {
                    $(".image_annotation_control").show();
                    await $this.toggle_annotations(true);
                }
            });
        }
        iiifLayer.once('load', async function() {
                if (this.options.maxBounds) {
                    $this.image_map.fitBounds(this.options.maxBounds);
                }
                $(".leaflet-spinner").hide();

                // Reveal the toggle button and show annotations by default if any exist
                if (window.map_annotation && await window.map_annotation.hasAnnotations(img)) {
                    $(".image_annotation_control").show();
                    await $this.toggle_annotations(true);
                }
            });
    }

    rotate_image() {
        this.degrees -= 90;
        this.image_map.setBearing(this.degrees);
    }
}

L.Control.Rotate_Button = L.Control.extend({
    options: {
        position: 'topleft'
    },
    onAdd: function(map) {
        var container = L.DomUtil.create('div', 'leaflet-bar leaflet-control rotate_control');
        container.title = 'Rotate Image';

        var button = L.DomUtil.create('a', 'leaflet-control-button', container);
        button.href = '#';
        button.setAttribute('role', 'button');
        button.setAttribute('aria-label', 'Rotate Image');
        button.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-arrow-counterclockwise" viewBox="0 0 16 16" style="margin-top: 7px;"><path fill-rule="evenodd" d="M8 3a5 5 0 1 1-4.546 2.914.5.5 0 0 0-.908-.417A6 6 0 1 0 8 2z"></path><path d="M8 4.466V.534a.25.25 0 0 0-.41-.192L5.23 2.308a.25.25 0 0 0 0 .384l2.36 1.966A.25.25 0 0 0 8 4.466"></path></svg>';

        L.DomEvent.disableClickPropagation(container);
        L.DomEvent.disableScrollPropagation(container);
        L.DomEvent.on(button, 'click', function(e) {
            L.DomEvent.stop(e);
            image_manager.rotate_image();
        });

        return container;
    },
    onRemove: function(map) {}
});

L.Control.Annotation_Button = L.Control.extend({
    options: {
        position: 'topleft'
    },
    onAdd: function(map) {
        var container = L.DomUtil.create('div', 'leaflet-bar leaflet-control image_annotation_control');
        container.title = 'Toggle Annotations';

        var button = L.DomUtil.create('a', 'leaflet-control-button', container);
        button.href = '#';
        button.setAttribute('role', 'button');
        button.setAttribute('aria-label', 'Toggle Annotations');
        button.style.display = 'flex';
        button.style.alignItems = 'center';
        button.style.justifyContent = 'center';
        button.innerHTML = '<i class="bi bi-pencil-square" style="font-size: 16px; line-height: 1;"></i>';

        L.DomEvent.disableClickPropagation(container);
        L.DomEvent.disableScrollPropagation(container);
        L.DomEvent.on(button, 'click', function(e) {
            L.DomEvent.stop(e);
            image_manager.toggle_annotations();
        });

        return container;
    },
    onRemove: function(map) {}
});