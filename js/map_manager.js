class Map_Manager {
  constructor(properties) {

    for (var p in properties){
        this[p]=properties[p]
    }
    if (this.params){
        if (this.params.hasOwnProperty('z')){
            this.z = Number(this.params['z'])
        }
         if (this.params.hasOwnProperty('c')){
            var c = this.params['c'].split(',')
            this.lat= Number(c[0])
            this.lng = Number(c[1])
        }

    }else{
        this.params={}
    }
     this.map = L.map('map',{doubleClickZoom: true,maxZoom: 21,}).setView([this.lat, this.lng], this.z);


  }
  init(){
    var $this=this
    L.control.scale().addTo( this.map);
    this.map.createPane('left');
    var right_pane=  this.map.createPane('right');
    this.map.on('dragend', function (e) {
       $this.update_map_pos()

    });
    this.map.on('zoomend', function (e) {
        $this.update_map_pos()

    });
    this.map.on('moveend', function (e) {
        $this.update_map_pos()
    });
    this.map.on('click', function(e) {

        const interactiveClasses = ['leaflet-interactive', 'leaflet-sbs-range'];
        try{

        
        if (interactiveClasses.some(cls => e.originalEvent.target.classList.contains(cls))) {
            // The user clicked a marker, a polygon hitbox, or the split control, so ignore
            return; 
        }
        var text = LANG.MAP.MAP_SEARCH;
        var html=`<button type="button" id="" class="btn btn-primary compressed" onclick="filter_manager.handle_point_search(${e.latlng.lat},${e.latlng.lng});">${text}</button>`


        $this.popup= L.popup(window.innerWidth < 768 ? Object.assign({}, $this.popup_options, { autoPan: false }) : $this.popup_options)
        .setLatLng(e.latlng)
        .setContent(html)
        .openOn($this.map)
        }catch(err){
            console_log("Error handling map click",err)
        }
      
       
    });
    

    //this.add_legend()

    L.control.layer_list({ position: 'bottomleft' }).addTo( this.map);
    var html=  "<label class='form-label  toggle-label' for='map_settings'><i class='bi bi-gear-fill'></i> "+LANG.MAP.MAP_SETTINGS+"<span class='arrow'></span></label>"
    html+="<div id='map_settings'>"
    html+="<div class='form-check form-switch'><label for='toggle_marker_checkbox'>"+LANG.MAP.MARKER_TOGGLE+"</label> <input id='toggle_marker_checkbox' class='form-check-input' role='switch' type='checkbox' checked/></div>"
    html+="<div class='form-check form-switch'><label for='toggle_outline_checkbox'>"+LANG.MAP.LAYERS_OUTLINE_TOGGLE+"</label> <input id='toggle_outline_checkbox' class='form-check-input' role='switch' type='checkbox' checked/></div>"
    html+="<div class='form-check form-switch'><label for='toggle_auto_zoom_checkbox'>"+LANG.MAP.LAYERS_AUTO_ZOOM_TOGGLE+"</label> <input id='toggle_auto_zoom_checkbox' class='form-check-input' role='switch' type='checkbox'/></div>"
    html+="</div>"
    $("#layer_list_title").html(html)

 
    //
    $('#toggle_marker_checkbox').change(function() {
        if(this.checked) {
             section_manager.json_data[0].clustered_points.addTo(map_manager.map);
        }else{
             map_manager.map.removeLayer(section_manager.json_data[0].clustered_points);
        }
    });
     $('#toggle_outline_checkbox').change(function() {
        if(this.checked) {
            layer_manager.outlineLayer.addTo(map_manager.map);
        }else{
            map_manager.map.removeLayer(layer_manager.outlineLayer);
        }
    });

   map_manager.map.on('warpedmapadded', (event) => {
    // when the layer is added, update the associated buttons
    // reconstruct the original string from the event object
    const reconstructedString = Object.entries(event)
    .filter(([key, value]) => !isNaN(key) && typeof value === 'string' && value.length === 1)
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([key, value]) => value)
    .join('');
    
    const entry = layer_manager.warpedLayerIndex[reconstructedString];
  
    if (!entry) {
        console.warn("No metadata for warped map:", annotationUrl);
        return;
    }
    const section_id = entry.section_id;
    const item_id = entry.item_id;
    const but_id = `item_${section_id}_${item_id}`;
    

    layer_manager.layer_load_complete(but_id);
    
    if(typeof section_id !== "undefined" && typeof item_id !== "undefined" ){
        var item = filter_manager.get_item(section_id,item_id);
        filter_manager.update_parent_but(section_id, item.parent_id);
        var hitbox_layer = map_manager.add_hitbox_layer(item);
        entry.layer_obj.hitbox_layer = hitbox_layer;//keep track for later removal
    
    }else{
        console_log(but_id,"Could not find section_id and item_id for hitbox layer",section_id,item_id)
    }

     map_manager.update_popup(section_id,item_id);
    });
    map_manager.map.on('layerremove', (e) => {
        //when a layer is removed, also remove the hitbox layer if it exists
        if (e?.layer?.hitbox_layer) {
            map_manager.map.removeLayer(e.layer.hitbox_layer);
            map_manager.hide_highlight_feature();
            //also close the popup if the layer is removes
            // if(map_manager.popup){
            //     map_manager.popup.remove()
            //     map_manager.popup=null
            // }
        }
        
    });

  }
  update_popup(section_id,item_id){
    //update the popup if it's visible
    try{
        const el = document.getElementById(`item_${section_id}_${item_id}_popup`);
        if (el.classList.contains("popup_info") ){
            if(layer_manager.is_on_map(section_id+"_"+item_id)){
                el.classList.add("layer-active");
            }else{
                 el.classList.remove("layer-active");
            }
        }
    }catch(e){
        //no popup found
        //console.log(`item_${section_id}_${item_id}_popup not found`)
    }
  }
  add_hitbox_layer(resource_obj) {
    const $this = this;
    console_log(resource_obj.geojson)
    const paneName = `item_${resource_obj.section_id}_${resource_obj.id}`;

    // Ensure the pane exists before mounting the hitbox
    if (!this.map.getPane(paneName)) {
        this.map.createPane(paneName);
    }

    const hitbox = L.geoJSON(extractGeoJSON(resource_obj.geojson), {
        pane: paneName,
        style: {
            opacity: 0,
            fillOpacity: 0,
            weight: 0
        },
        interactive: true
    });

    hitbox.on('mouseover', function (e) {
        $this.map.getContainer().style.cursor = 'pointer';
       $this.show_highlight_geo_json(resource_obj.geojson, true);
    });

    hitbox.on('mouseout', function (e) {
        $this.map.getContainer().style.cursor = '';
        $this.hide_highlight_feature();
    });

    hitbox.on('click', function (e) {

        L.DomEvent.stopPropagation(e);
       var latlng = map_manager.map.mouseEventToLatLng(e.originalEvent)
        $this.click_lat_lng = L.latLng(latlng.lat,latlng.lng);
        $this.popup_show(resource_obj);
    });

    hitbox.addTo(this.map);

    return hitbox;
}

     update_map_pos(no_save){
        var c = this.map.getCenter()
        this.set_url_params("c",c.lat+","+c.lng)
        this.set_url_params("z",this.map.getZoom())
        if(!no_save){
            save_params()
        }
//        // also update the table view if table bounds checked
//        table_manager?.bounds_change_handler();

        //update the search results if search results checked
        if ($('#filter_bounds_checkbox').is(':checked')){
             filter_manager?.update_bounds_search();
        }
    }

    move_map_pos(_params){
        console.log("move_map_pos",_params)
        var z = Number(_params['z'])
        var c = _params['c'].split(',')
        var lat= Number(c[0])
        var lng = Number(c[1])
         this.map.setView([lat, lng], z, {animation: true});
    }

    set_url_params(type,value){
        // allow or saving details outside of the filter list but
        //added to the json_str when the map changes
         this.params[type]= value

    }

 popup_show(item){
    var html = '';
    var $this=this
    var id = null
    // On mobile the sidebar is stacked vertically, not beside the map, so the 260px
    // autoPanPadding that keeps popups clear of the desktop sidebar causes the map to
    // pan wildly on narrow screens. Disable autoPan entirely below 768px.
    var opts = window.innerWidth < 768
        ? Object.assign({}, this.popup_options, { autoPan: false })
        : this.popup_options;
    if(!item){
        var html = '<div id="popup_content"><div class="spinner_wrapper" style="text-align:center"><div class="spinner-border spinner-border-sm" role="status"></div></div></div>'

    }else{
        var item_id=item.id
        var section_id=item.section_id
        var section = section_manager.json_data[section_id];
        
        id = `item_${section_id}_${item_id}`;
        // get the existing slider values
        var t = $("." + id+'_slider').slider("value");
        var c = $("." + id+'_color_remove'+'_slider').slider("value");
        var extra = `<div class="item_thumb_container"><img class="item_thumb" src="${item[section['image_col']]}" /></div>`

        // adjust the popup details depending on layer visibility
        var _class = "popup_info"; //base class
        if(layer_manager.is_on_map(section_id+"_"+item_id)){
            _class += " layer-active" // mix-in showing layer controls
        }
        var html = layer_manager.get_layer_html(section_id,item_id,_class,extra,"_popup")
    }
    this.popup= L.popup(opts)
        .setLatLng(this.click_lat_lng)
        .setContent(html)
        .openOn(this.map)
        .on("remove", function () {
            $this.show_highlight_geo_json()
            });
    if(id){
        this.map.once("popupopen", function () {
            // autoPan may animate the map after popupopen fires, stealing focus.
            // Wait for the pan to finish before focusing.
            $this.map.once("moveend", function () {
                var toggleBtn = document.getElementById(id + "_toggle");
                if (toggleBtn) { toggleBtn.focus(); }
            });
            // If the map doesn't need to pan, moveend won't fire — fall back with a short delay.
            setTimeout(function () {
                var toggleBtn = document.getElementById(id + "_toggle");
                if (toggleBtn && !toggleBtn.matches(":focus")) { toggleBtn.focus(); }
            }, 50);
        });
    }
    if(item){
        // add active class if the layer is visible  
        // create and set slider values
        layer_manager.make_slider(id+'_slider',t)
        layer_manager.make_remove_color_slider(id+'_color_remove'+'_slider',c)
        //sync the split control
        if (layer_manager.split_left_layers.includes(id)) {
            $("." + id + "_left").addClass("split_cell_active");
        }
        if (layer_manager.split_right_layers.includes(id)) {
            $("." + id + "_right").addClass("split_cell_active");
        }

        analytics_manager.track_event("web_map","click","layer_id",`${section_id}_${item_id}`)
        }
     }
      show_highlight_geo_json(geo_json,_no_fill){
        let fill_opacity=.5
        if (_no_fill){fill_opacity=0}
        var $this=this
        // when a researcher hovers over a resource show the bounds on the map
        this.hide_highlight_feature();

        if (geo_json?.geometry && geo_json.geometry.type =="Point" || geo_json?.type=="MultiPoint"){

            //special treatment for points
            this.highlighted_feature = L.geoJSON(geo_json, {
                interactive: false, 
              pointToLayer: function (feature, latlng) {
                        return L.marker(latlng, {icon: $this.get_marker_icon()});
                        interactive: false 
                }
            }).addTo(this.map);
        }else{
           try{
            this.highlighted_feature =  L.geoJSON(geo_json,{
            interactive: false ,
            style: function (feature) {
                return {color: "#fff",fillColor:"#fff",fillOpacity:fill_opacity};
            }
            }).addTo(this.map);
           }catch(e){
            console_log("geo_json error",geo_json)
           }
           
        }

    }
     hide_highlight_feature(){
        if (typeof(this.highlighted_feature) !="undefined"){
            this.map.removeLayer(this.highlighted_feature);
            delete this.highlighted_feature;
        }
    }
      
     highlight_marker(_id){
        var markers = section_manager.json_data[0].geojson_markers
        for(var i=0;i<markers.length;i++){
            if(markers[i]._layers[Object.keys(markers[i]._layers)[0]].feature.properties.id==_id){
                var extra='style="border-color: black;"'
              markers[i]._layers[Object.keys(markers[i]._layers)[0]]._icon.innerHTML='<span class="marker" '+extra+'/>'
               break;
            }
        }
    }
    get_marker_icon(extra){
        // define a default marker
        return L.divIcon({
          className: "marker_div",
          iconAnchor: [0, 8],
          labelAnchor: [-6, 0],
          popupAnchor: [0, -36],
          html: '<span class="marker" '+extra+'/>'
        })
    }

    show_layer_select(_layer_id){
        var trigger_map_click=false
        // triggered when there is an update
         if (typeof(_layer_id)!="undefined"){
            this.selected_layer_id = _layer_id
         }
         // if the _layer_id is not set and the this.selected_layer_id is no longer on the map trigger a new map click with the first layer
         if (!_layer_id || !layer_manager.is_on_map(this.selected_layer_id) ){

            // make sure there are still layers left
            if(layer_manager.layers.length>0){
                this.selected_layer_id=layer_manager.layers[0].id
                trigger_map_click = true
            }else{
                this.popup_close()

                return
            }

        }

        var html = layer_manager.get_layer_select_html(this.selected_layer_id,"map_manager.set_selected_layer_id")
         $("#layer_select").html(html)
         //also return the html for direct injection
         if (trigger_map_click &&  $("#layer_select").length){
            this.map_click_event()

         }
         return html
     }
     map_zoom_event(_bounds){
        var bounds
        if (_bounds){
            bounds=_bounds
        }else{
           bounds=this.highlighted_feature.getBounds()
        }

        var zoom_level = this.map.getBoundsZoom(bounds)
        //prevent zooming in too close
        if (zoom_level>19){
            this.map.flyTo(bounds.getCenter(),19);
        }else{
            this.map.flyToBounds(bounds);
        }
        //this.scroll_to_map()
     }
     scroll_to_map(){
            console.log("Scroll to map")
         $('html, body').animate({
                scrollTop: $("#map").offset().top
            }, 1000);
     }
      get_selected_layer(){
        // start with the last layer (top) if not yet set - check to make use the previous selection still exists

        if (!this.selected_layer_id || !layer_manager.is_on_map(this.selected_layer_id) ){
            if ( layer_manager.layers.length>0){
                this.selected_layer_id=layer_manager.layers[layer_manager.layers.length-1].id
            }else{
                console.log("No layers for you!")
                return
            }

        }
        return layer_manager.get_layer_obj(this.selected_layer_id);
    }
     map_click_event(lat_lng,no_page){

        var $this=this
        if(lat_lng){
            $this.click_lat_lng=lat_lng
        }

        // identify any feature under where the user clicked
        //start by removing the existing feature
        if (this.highlighted_feature) {
          this.map.removeLayer(this.highlighted_feature);
        }


       // analytics_manager.track_event("web_map","click","layer_id",this.get_selected_layer()?.id)
        //start by using the first loaded layer
        var layer = this.get_selected_layer()
        console_log("Get selected layer",layer)
        if (!layer){

            return
        }
         // show popup
         console.log("popup_show....")
        this.popup_show();
        var query_base =false
        try{
         var query_base = layer.layer_obj.query()
        }catch(e){

            this.show_popup_details()
            return
        }

        // if the layer is a point - add some wiggle room
        if(layer.type=="esriPMS"){
            query_full=query_base.nearby(this.click_lat_lng, 5)
        }else{
            query_full=query_base.intersects(this.click_lat_lng)

        }
        if (no_page){
            var query_full =query_base
        }else{
            var query_full = query_base.limit(this.limit)
        }
        this.run_query(query_full)


    }

    add_legend(){
        var header ="<span class='legend_title'>"+"</span>"
        //add custom control
        L.Control.MyControl = L.Control.extend({
          onAdd: function(map) {
            var el = L.DomUtil.create('div', 'legend');
            el.innerHTML = header+'<div id="legend"></div>';
            return el;
          },
          onRemove: function(map) {
            // Nothing to do here
          }
        });

        L.control.myControl = function(opts) {
          return new L.Control.MyControl(opts);
        }

        L.control.myControl({
          position: 'bottomright'
        }).addTo(this.map);
    }
     show_popup_details(_features){
           console.log("show pop up details",_features)
           var $this =this
           console.log( map_manager.selected_layer_id,"before")
           var layer = this.get_selected_layer()
           if(!layer){
                this.popup_close()
                return
           }
           console.log(layer.id,"after")
           var layer_select_html="<span id='layer_select'>"+ this.show_layer_select(layer.id)+"</span>"
          // make sure at least one feature was identified.
          var  html =layer_select_html
          $this.features=_features

          if (typeof(_features)!="undefined" && _features.length > 0) {
            // Add in next and previous buttons
            // show the feature layer

            if (_features.length>1){
              $this.last_click_features=_features
              var prev_link="<a href='javascript:map_manager.show_popup_details_show_num(-1)' id='popup_prev' class='disabled_link'>« "+LANG.IDENTIFY.PREVIOUS+"</a> "
              var next_link=" <a href='javascript:map_manager.show_popup_details_show_num(1)' id='popup_next' class='disabled_link' onclick=''>"+LANG.IDENTIFY.NEXT+" »</a>"
              html += "<span class=''>"+LANG.IDENTIFY.FOUND+" "+_features.length+"</span> <a href='javascript:table_manager.generate_table(map_manager.last_click_features);table_manager.show_total_records(map_manager.last_click_features.length);$(\"#data_table_spinner\").hide();'>"+LANG.IDENTIFY.SHOW_IN_TABLE+"</a><br/>"
              html += "<table id='popup_control_table'><tr><th>"+prev_link+"</th><th><span class=''>"+LANG.IDENTIFY.SHOWING_RESULT+"</span> <span id='popup_result_num'></span></th><th>"+next_link+"</th></tr></table>"
            }


            html += "<div id='popup_scroll'><table id='props_table'>"
            html+="</table></div>"
            html+= "<a href='javascript:map_manager.map_zoom_event()'>"+LANG.IDENTIFY.ZOOM_TO+"</a><br/>"
          } else {
            html = LANG.IDENTIFY.NO_INFORMATION+"<br/>"+layer_select_html
          }
           setTimeout(function(){
               $("#popup_content").html(html)
                //show the first returned feature
                $this.features =  _features
                if(typeof(_features)!="undefined" && _features?.length > 0){
                    console_log( $this.features,"Delayed")
                    $this.show_popup_details_show_num()
                }

           }, 300);

        }


         show_popup_details_show_num(num){

        if (!num){
            // default setting
            this.result_num=0
        }else{
            this.result_num=this.result_num+num
        }
        this.show_highlight_geo_json(this.features[this.result_num])
        var props= this.features[this.result_num].properties

        var html=''
         for (var p in props){
            var val = String(props[p]).hyper_text()
            html+="<tr><td>"+p+"</td><td>"+val+"</td></tr>"
         }
        $("#props_table").html(html)
        // update the text
        $("#popup_result_num").html(this.result_num+1)
        //update the controls
         if(this.result_num>0){
            $("#popup_prev").removeClass("disabled_link")
        }else{
            $("#popup_prev").addClass("disabled_link")
        }

        if(this.result_num<this.features.length-1){
            $("#popup_next").removeClass("disabled_link")
        }else{
            $("#popup_next").addClass("disabled_link")
        }
    }
    show_layer_select(_layer_id){
        var trigger_map_click=false
        // triggered when there is an update
         if (typeof(_layer_id)!="undefined"){
            this.selected_layer_id = _layer_id
         }
         // if the _layer_id is not set and the this.selected_layer_id is no longer on the map trigger a new map click with the first layer
         if (!_layer_id || !layer_manager.is_on_map(this.selected_layer_id) ){

            // make sure there are still layers left
            if(layer_manager.layers.length>0){
                this.selected_layer_id=layer_manager.layers[0].id
                trigger_map_click = true
            }else{
                this.popup_close()

                return
            }

        }

        var html = layer_manager.get_layer_select_html(this.selected_layer_id,"map_manager.set_selected_layer_id")
         $("#layer_select").html(html)
         //also return the html for direct injection
         if (trigger_map_click &&  $("#layer_select").length){
            this.map_click_event()

         }
         return html
     }

      set_selected_layer_id(elm){
        var $this= this
        $this.selected_layer_id =$(elm).val();
        // retrigger the click event
        // map_manager.map_click_event()
        //turn off other layer
//         for (var i in layer_manager.layers){
//            var l = layer_manager.layers[i]
//            if (l.id!=$this.selected_layer_id){
//             l.layer_obj.setInteractive(false)
//            }
//         }
    //move the layer in question to the top

    $("#sortable_layers").prepend($("#"+$this.selected_layer_id+"_drag"));
    layer_manager.update_layer_order();
        var layer= layer_manager.get_layer_obj($this.selected_layer_id)




         if ($this.highlighted_feature){
            $this.map.removeLayer($this.highlighted_feature)
         }

        this.popup_close()
        if(layer.type=="GeoJSON"){
          var ev = document.createEvent("MouseEvent");
          var offset = $("#map").offset()
          var el = document.elementFromPoint(offset.top+$this.click_x_y["y"],offset.left+$this.click_x_y["x"])
            ev.initMouseEvent(
                "click",
                true, true,
                window, null,
                0,0,  offset.left+$this.click_x_y["x"], offset.top+$this.click_x_y["y"], /* coordinates */
                false, false, false, false, /* modifier keys */
                0 /*left*/, null
            );
            el.dispatchEvent(ev);
        }else{
            $this.mousedown_time=0
            $this.map.fireEvent('click',{latlng:map_manager.click_lat_lng })
        }


    }
     try_identify(){

        // for dynamic features services - try identify instead
        var $this=this;
        var layer = this.get_selected_layer()

        try{
            // todo - we may need to identify by a specific layer by adding  ".layers('visible:0')"
            layer.layer_obj.identify().simplify($this.map,1).on($this.map).at(this.click_lat_lng).run(function (error, featureCollection) {

                   $this.show_popup_details(featureCollection?.features)
            });
        }catch(e){
              console_log("identify query error",e)
              $this.show_popup_details()
            throw "no identify";
        return
      }

    }
     popup_close(){
        if (this.popup){
            this.map.closePopup();
            if (this.highlighted_feature) {
              this.map.removeLayer(this.highlighted_feature);
            }
        }
        delete this.popup;
    }
 }