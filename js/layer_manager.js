/**
 * Description. A layer object to control what is shown on the map
 *
 * @file   This files defines the Layer_Manager class.
 * @author Kevin Worthington
 *
 * @param {Object} properties     The properties passed as a json object specifying:


*/

class Layer_Manager {
  constructor(properties) {
    //store all the properties passed
    for (var p in properties){
        this[p]=properties[p]
    }
    // manage the
    // keep track of the layers that are added to the map
    this.layers=[]
    this.image_layers=[]

    if(typeof(this.layers_list)=="undefined"){
        this.layers_list=[]
    }
    //keep reference to the basemap
    this.basemap_layer;

    var osmUrl='http://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
	var osmAttrib='Map data &copy; OpenStreetMap contributors';

	//Plugin magic goes here! Note that you cannot use the same layer object again, as that will confuse the two map controls
	var osm2 = new L.TileLayer(osmUrl, {minZoom: 0, maxZoom: 13, attribution: osmAttrib });
    this.miniMap = new L.Control.MiniMap( osm2,{toggleDisplay: true}).addTo(map_manager.map);
//
    // fixing the minimap partial display
    setTimeout(() => {
      const mini = this.miniMap._miniMap;

      if (!mini) return;

      mini.invalidateSize();
      mini.setView(
        map_manager.map.getCenter()

      );
    }, 2000);

    this.side_by_side= L.control.sideBySide([], []).addTo(map_manager.map);

    this.split_left_layers=[];
    this.split_right_layers=[];

    //  only show the table for specific types
    this.table_types=["esriSFS","esriSMS","esriPMS","esriSLS","vector","GeoJSON","mapserver","featurelayer"]
    //
    var $this=this
    // make the map layers sortable
    // make the map layers sortable
    $("#sortable_layers").sortable({
        start: function(event, ui) {
             $(ui.item).addClass('highlight');
        },
        stop: function(event, ui) {
            $this.update_layer_order();
        },
        update: function(event, ui) {
           $('#sortable_layers li').removeClass('highlight');
        },
        out: function(event, ui) {
           $('#sortable_layers li').removeClass('highlight');
        }
    });
    // when the map_panel resizes update the map_panel_scroll_content
    $('#sortable_layers').bind('resize', function(){
       $("#map_panel_scroll_content").height($("#map_panel").height())
    });
    $("#map_panel_scroll").scroll( function(e) {
         $("#map_panel").offset({top:-$(this).scrollTop()+$("#map_panel_wrapper").offset().top})
    });
    $("#map_panel_wrapper").bind("mousewheel",function(ev, delta) {
        var scrollTop = $("#map_panel_scroll").scrollTop();
       $("#map_panel_scroll").scrollTop(scrollTop-Math.round(delta));
    });

        $(document).on('keydown', '.leaflet-marker-icon', function(e) {
        // 13 is 'Enter', 32 is 'Space'
        if (e.which === 13 || e.which === 32) {
            // Trigger the Leaflet 'click' event
            $(this).trigger('click');
            
            // Prevent page from scrolling down if 'Space' is pressed
            e.preventDefault();
        }
    });

  }
  update_layer_order(){
    //based on the sortable

    //note that the layer order is reversed
    var ext ="_drag"
    var children =  $("#sortable_layers").children('.drag_li').get().reverse()
    var layers = []
    for (var i =0; i<children.length;i++){
        var id = $(children[i]).attr('id')
        if(typeof(id)!="undefined"){
            var _id = id.substring(0,id.length-ext.length);

            this.map.getPane(_id).style.zIndex = i+100;
            layers.push(this.get_layer_obj(_id.replace("item_","")))
        }

    }
    // update the layer order and url
    this.layers=layers;
    this.set_layers_list()

  }
  add_layer_toggle(section_id,item_id){
  // called from the add/remove button
    var id = "item_"+section_id+"_"+item_id;

    if($("#"+id+"_toggle").html()==LANG.RESULT.REMOVE){
        this.remove_feature_layer(id)
    }else{
        $("#"+id+"_toggle").addClass("progress-bar-striped progress-bar-animated")

        var item = filter_manager.get_item(section_id,item_id);
        //layer_manager.toggle_layer section_id,item_id,type,drawing_info,url,z,item_ids
        layer_manager.toggle_layer(section_id,item_id,item.type,item.drawing_info,item.url)//,false,false,this.layers_list.length)//,,false,match.URL)
         var layer =  this.get_layer_obj(section_id+"_"+item_id)
         this.map.addLayer(layer.layer_obj)
    }

  }
  remove_feature_layer(_layer_id){

    var layer_id=_layer_id.replace("item_","")
    var layer =  this.get_layer_obj(layer_id)

    if (layer) {
        layer._hasZoomed = false; // Reset the zoom flag when removed
    }

    console.log("remove_feature_layer",layer_id,layer)
    this.map.removeLayer(layer.layer_obj);

    $("."+_layer_id+"_toggle").removeClass("active")
    $("."+_layer_id+"_toggle").html(LANG.RESULT.ADD) // revert to Add button text
    $("."+_layer_id+"_toggle").removeClass('btn-danger').addClass('btn-primary');
    $("#"+_layer_id+"_drag").remove();
    $("."+_layer_id+"_zoom").hide();
    ////        $this.remove_legend(_resource_id);

    for(var i =0;i<this.layers.length;i++){

            if (this.layers[i].id==layer_id){
               this.layers.splice(i,1)
               break
            }
      }
   

    this.update_layer_count();
    this.set_layers_list();
    this.layer_list_change();

    // check if the split control needs updating
    if (this.split_right_layers[0]==_layer_id){

        this.split_right_layers=[]
    }
    if (this.split_left_layers[0]==_layer_id){
        this.split_left_layers=[]
    }

    this.toggle_split_control();

    // Hide annotation layer if one was drawn for this item.
    if (window.map_annotation) {
        window.map_annotation.hideAnnotation(layer.resource_obj["section_id"], layer.resource_obj["id"]);
    }

    // update the parent button
    var id_parts = layer.id.split("_");
    var section_id= id_parts[0]
    var item_id=id_parts[1]
    var item = filter_manager.get_item(section_id,item_id);

     map_manager.update_popup(section_id,item_id)
    // slight delay to account of removing layer
    setTimeout(
        filter_manager.update_parent_but(section_id,item.parent_id)
    , 1000);
  }
  get_layer_obj(_resource_id){
     //param _resource_id: section_id+"_"+child_id
      for(var i =0;i<this.layers.length;i++){

            //console.log(temp_layer,"VS",_resource_id)
            if ( this.layers[i].id==_resource_id){
                return  this.layers[i]
            }
      }
      // if no layer was returned - maybe we are controls
     if(_resource_id =="basemap"){
        this.basemap_layer.type="basemap"
        return this.basemap_layer

     }
      if(_resource_id ==-1){

          console.log("unable to find the _resource_id in get_layer_obj",_resource_id)
      }
     return false
  }
  is_on_map(_resource_id){
   //param _resource_id: section_id+"_"+child_id
    var layer = this.get_layer_obj(_resource_id)
    if (layer){
        return true;
    }else{
        return false;
    }
  }

  toggle_layer(section_id,item_id,type,drawing_info,url,z,item_ids){
    analytics_manager.track_event("map_tab","show_layer","layer_id",`${section_id}_${item_id}`)
    var but_id = "item_"+section_id+"_"+item_id;
    var pane="item_"+section_id+"_"+item_id;
    var $this = layer_manager;
    var layer =false;


    // either add or hide a layer
    var resource = filter_manager.get_item(section_id,item_id)
    try {
        var parent_id=resource.parent_id
        var section = section_manager.get_section_details(section_id)
    }catch(e){
        console_log("unable to get section details")
    }

    this.add_layer(section_id,item_id,type,drawing_info,url,z,item_ids)
    if(type!="csv_geojson"){
        $this.add_to_map_tab(section_id,item_id,z);
        return
     }


  }
  zoom_layer(_id,item_id){
      var resource = filter_manager.get_item(_id,item_id)

     var layer =  this.get_layer_obj(_id+"_"+item_id);
      // the zoom is dependent on the type
     if(layer.type=="featurelayer"){// todo make this more inclusive of other types that use esri-leaflet
        layer.layer_obj.query().bounds(function (error, latlngbounds) {
            if (latlngbounds) {
                map_manager.map.fitBounds(latlngbounds);
            }
        });
     }else if(layer.type=="mapservice" || layer.type=="image"){
       
         map_manager.map_zoom_event(L.geoJSON(layer.resource_obj.geojson).getBounds())
     }else{
      map_manager.map_zoom_event(layer.layer_obj.getBounds())
     }
  }
  add_to_map_tab(section_id,item_id,_z){
        var $this = this;
        var item = filter_manager.get_item(section_id,item_id)
        var html=this.get_layer_html(section_id,item_id,"ui-state-default drag_li basemap_layer","","_drag")
        // add item to the beginning
        $("#sortable_layers").prepend(html)
        $("#sortable_layers" ).trigger("resize");

        var id = "item_"+section_id+"_"+item_id
//        // add interactivity
//        this.make_color_palette(id+'_line_color',"color")
//        this.make_color_palette(id+'_fill_color',"fillColor")

        this.make_slider(id+'_slider',100)
        this.make_remove_color_slider(id+'_color_remove'+'_slider',0)


  }
  get_layer_header_html(item,limit_text=true){
      var section=section_manager.get_section_details(item.section_id);
        var title = item[section["title_col"]]

        var _class=""
        

    var  html =`<div class='item_title ${_class} font-weight-bold '>${title}</span></div>`
    if(item[section.date_col] !== ""){
     html+="<div class='item_text_sm'>Date:<b> "+item[section.date_col]+"</b></div>"
    }
     return html;

  }
  get_layer_html(section_id,item_id,_class,_extra,elm_suffix){
        var item = filter_manager.get_item(section_id,item_id);
   
         // reference using the parent and child id joined by an "_"
        var id = "item_"+section_id+"_"+item_id
        var elm_id=id+elm_suffix

        //make the add button toggle between 'romove'
        var text = LANG.RESULT.ADD
        var add_class ="btn-primary"
        if(layer_manager.is_on_map(section_id+"_"+item_id)){
            add_class ="btn-danger"
            text = LANG.RESULT.REMOVE
        }
      
        var download_link = false//filter_manager.get_download_link(item)
        //var dcat_bbox = item.dcat_bbox
        //
        var html = "<li class=' "+_class+"' onmouseover='filter_manager.show_highlight("+section_id+",\""+item_id+"\",true);' onmouseout='map_manager.hide_highlight_feature();' id='"+elm_id+"'  >"
        html+="<div class='left-div-map'>"
        html+="<div class='grip'><i class='bi bi-grip-vertical'></i></div>"
        html+=this.get_layer_header_html(item)
        html+=_extra


        html+="<div class='left-div-map-buttons'>"
        html+=`<button type="button" id="${id}_toggle" class="btn ${add_class} ${id}_toggle" onclick="layer_manager.add_layer_toggle('${section_id}','${item_id}')">${text}</button>`

        html+=`<button type="button" class="btn btn-primary item_zoom ${id}_zoom" onclick="layer_manager.zoom_layer('${section_id}','${item_id}')">Zoom</button>`
         if(download_link){
              html +=download_link;
         }
        html +="<button type='button' class='btn btn-primary' onclick='filter_manager.select_item(\""+section_id+"\",\""+item_id+"\")'>"+LANG.RESULT.DETAILS+"</button>"
       
        html+='</div>'
        html+='</div>'

       if ($.inArray(item.type,this.table_types)>-1){
           html +="<button type='button' class='btn btn-primary right_but' onclick='layer_manager.show_table_data(\""+section_id+"_"+item_id+"\")'><i class='bi bi-table'></i></button>"
       }
       // Annotation toggle button — shown for any item that has a IIIF URL.
       // Becomes active once showAnnotation() is called; hidden until layer loads.
       if (item["IIIF"]) {
           html += `<button type="button" id="${id}_annotation_but" class="btn btn-outline-secondary annotation_but" style="display:none;" title="Toggle annotation" onclick="window.map_annotation && window.map_annotation.toggleAnnotation('${item["IIIF"]}','${item["url"]}','${section_id}','${item_id}')"><i class="bi bi-pencil-square"></i></button>`;
       }

//
//        if (typeof(o.color)!="undefined"){
//          html += "<div class='color_box'><input type='text' id='"+id+"_line_color' value='"+o.color+"'/><br/><label for='"+id+"_line_color' >"+LANG.MAP.OUTLINE_COLOR+"</label></div>"
//        }
//        if (typeof(o.fillColor)!="undefined"){
//         html += "<div class='color_box'><input type='text' id='"+id+"_fill_color' value='"+o.fillColor+"'/><br/><label for='"+id+"_fill_color' >"+LANG.MAP.Fill_COLOR+"</label></div>"
//        }
//        if ($.inArray(layer.type,["esriPMS","esriSMS"])==-1){
        html+=' <div class="stacked-div-map">'
        html += this.get_slider_html(id);// to control opacity

         html += "<br/>"+this.get_slider_html(id+'_color_remove',LANG.MAP.REMOVE_COLOR);// to control color removal

//        }
        html+='</div>'
        html+=this.get_split_cell_control(section_id,item_id)
        html +='</li>'
        return html;
  }

  get_split_cell_control(section_id, item_id) {
  const baseClass = `item_${section_id}_${item_id}`;

  return `
    <table class="split_table">
      <tr>
        <td 
          class="split_left split_cell ${baseClass}_left"
          onclick="layer_manager.split_map(this,'${section_id}','${item_id}','left')">
        </td>
        <td class="split_middle"></td>
        <td 
          class="split_right split_cell ${baseClass}_right"
          onclick="layer_manager.split_map(this,'${section_id}','${item_id}','right')">
        </td>
      </tr>
    </table>
  `;
}
  split_map(elm, section_id, item_id, side) {
    var _resource_id = "item_" + section_id + "_" + item_id;

    // reset conflicts
    if (side == "right" && this.split_left_layers[0] == _resource_id) {
        $("." + _resource_id + "_left").removeClass("split_cell_active");
        this.split_left_layers = [];
        this.side_by_side.setLeftLayers([]);
    }

    if (side == "left" && this.split_right_layers[0] == _resource_id) {
        $("." + _resource_id + "_right").removeClass("split_cell_active");
        this.split_right_layers = [];
        this.side_by_side.setRightLayers([]);
    }

    var layer_obj = this.get_layer_obj(section_id + "_" + item_id).layer_obj;

    if (side == "right") {

        if (this.split_right_layers.length > 0) {
            // remove ALL right-side active states globally
            $("." + this.split_right_layers[0] + "_right")
                .removeClass("split_cell_active");

            this.side_by_side._rightLayer.getPane().style.clip = '';
            this.side_by_side.setRightLayers([]);

            if (this.split_right_layers[0] == _resource_id) {
                this.split_right_layers = [];
                this.toggle_split_control();
                return;
            }
        }

        this.split_right_layers = [_resource_id];
        this.side_by_side.setRightLayers([layer_obj]);

    } else {

        if (this.split_left_layers.length > 0) {
            $("." + this.split_left_layers[0] + "_left")
                .removeClass("split_cell_active");

            this.side_by_side._leftLayer.getPane().style.clip = '';
            this.side_by_side.setLeftLayers([]);

            if (this.split_left_layers[0] == _resource_id) {
                this.split_left_layers = [];
                this.toggle_split_control();
                return;
            }
        }

        this.split_left_layers = [_resource_id];
        this.side_by_side.setLeftLayers([layer_obj]);
    }

    // ✅ Activate ALL matching UI elements (sidebar + popup + anywhere)
    $("." + _resource_id + "_" + side)
        .addClass("split_cell_active");

    this.toggle_split_control();

    analytics_manager.track_event("map_tab", "split_view", "layer_id", `${section_id}_${item_id}`);
}
  toggle_split_control(){
    if (this.split_right_layers.length>0 || this.split_left_layers.length>0 ){
        $(".leaflet-sbs").show();
    }else{
        $(".leaflet-sbs").hide();
    }
  }

  make_color_palette(elm_id,_attr){
    var $this = this;
     $("#"+elm_id).drawrpalette()
        $("#"+elm_id).on("choose.drawrpalette",function(event,hexcolor){
            // make exception for basemap
            if (!_attr){
                $(".leaflet-container").css("background",hexcolor)
                return
            }
            var ext ="_line_color";// just needed for character count
            var id = $(this).attr('id')
            var _id = id.substring(0,id.length-ext.length)
            var layer =  $this.get_layer_obj(_id)
            var temp_obj = {}
            temp_obj[_attr]=hexcolor
            layer.layer_obj.setStyle(temp_obj)

            //make exception for markers
            if($.inArray(layer.type,["esriPMS","esriSMS"])>-1){
                //update existing and new markers
                if(_attr=="fillColor"){
                    $("._marker_class"+_id).css({"background-color":hexcolor})
                    $("<style type='text/css'> ._marker_class"+_id+"{ background-color:"+hexcolor+";} </style>").appendTo("head");
                }else{
                    $("._marker_class"+_id).css({"border-color":hexcolor})
                     $("<style type='text/css'> ._marker_class"+_id+"{border-color:"+hexcolor+";} </style>").appendTo("head");
                }

            }

            analytics_manager.track_event("map_tab","change_"+_attr,"layer_id",_id)

        })
        // make sure the panel shows-up on top
        $("#"+elm_id).next().next().css({"z-index": 10001});

  }


  get_slider_html(elm_id,title){
    if(!title){
        title=LANG.MAP.TRANSPARENCY
    }
    return "<div class='slider_box'> <label class='lil'>"+title+"</label><div class='"+elm_id+"_slider'></div></div>"
  }
  make_slider(elm_id,value){

    var $this = this
    $("."+elm_id).slider({
            min: 0,
            max: 100,
            value:value,
            range: "min",
            slide: function(event, ui) {
                layer_manager.updateLayerOpacity(this, ui, event);
            },
            // 'change' handles clicks on the slider bar or programmatic sets
            change: function(event, ui) {
                 layer_manager.updateLayerOpacity(this, ui, event);
            }

         });
  }
  //
    updateLayerOpacity(sliderEl, ui, event) {
        var $thisSlider = $(sliderEl);
        var ext = "_slider";
        var id = $thisSlider.attr('class').split(' ')[0];
        var _id = id.substring(0, id.length - ext.length).replaceAll("item_", "");

        // --- SYNC LOGIC ---
        // If the event has an 'originalEvent', it was moved by a human.
        // We now update all other sliders that share this same class.
        if (event && event.originalEvent) {
            $("." + id).not($thisSlider).slider("value", ui.value);
        }
        // ------------------

        var layer = this.get_layer_obj(_id);
        if (!layer) return;

        var type = layer.type;
        var val = ui.value / 100;
        var set_opacity = ["Map Service", "Raster Layer", "tms", "", "mapserver", "mapservice", "iiif", "AllMaps"];

        if ($.inArray(type, set_opacity) > -1) {
            layer.layer_obj.setOpacity(val);
        } else if ($.inArray(type, ["esriPMS", "esriSMS"]) > -1) {
            $("._marker_class" + _id).css({ "opacity": val });
        } else if ($.inArray(type, ["basemap"]) > -1) {
            layer.setOpacity(val);
        } else if ($.inArray(type, ["GeoJSON"]) > -1) {
            layer.layer_obj.eachLayer(function(l) {
                l.setStyle({ opacity: val, fillOpacity: val });
            });
        } else {
            layer.layer_obj.setStyle({ opacity: val, fillOpacity: val });
        }
    }
    make_remove_color_slider(elm_id,value){
        var $this = this
        $("."+elm_id).slider({
            min: 0,
            max: 1,
            step: 0.01,
            value:value,
            range: "min",
            change: function(event, ui) {
                layer_manager.updateLayerOpacity(this, ui, event);
            },
            slide: function(event, ui) {
                 layer_manager.updateLayerColorRemove(this, ui, event);
            }

    })
    }
     updateLayerColorRemove(sliderEl, ui, event){
         var $thisSlider = $(sliderEl);
        var ext = "_color_remove_slider";
        var id = $thisSlider.attr('class').split(' ')[0];
        var _id = id.substring(0, id.length - ext.length).replaceAll("item_", "");

        var linear = ui.value;
        var threshold = Math.pow(linear, 3); // nonlinear ramp

        if (event && event.originalEvent) {
            //sync logic - update all other sliders that share this same class
            $("." + id).not($thisSlider).slider("value", ui.value);
        }
        var layer = this.get_layer_obj(_id);

        layer.layer_obj.setRemoveColor({
            hexColor: layer.dominant_color,
            threshold: threshold,
            hardness: 0.8,
        });

     }

    get_service_method(r){
        for (var i=0;i<this.service_method.length;i++){
               if (r==this.service_method[i].name){
                    return this.service_method[i]
               }
        }
    }

  add_layer(section_id,item_id,_type,_drawing_info,url,_z,item_ids){
    var $this=this
    var update_url=false
    // create layer at pane
    console_log(section_id,item_id,"section and item")
    var resource = filter_manager.get_item(section_id,item_id); //section_manager.get_match(_resource_id)
    var layer_options = this.get_layer_options(section_id,item_id,url,_drawing_info)

    //create a pane for the resource

    var pane = this.map.createPane(`item_${section_id}_${item_id}`);
    // set the z if not already
    if(typeof(_z)=="undefined"){
          _z= this.layers.length
          update_url=true
    }

    this.map.getPane(`item_${section_id}_${item_id}`).style.zIndex = _z+100;

    var service_method = this.get_service_method(_type)
    console_log(_type,"_type")
    console_log(service_method,"service_method")
    console_log(layer_options.url)
    console_log(layer_options,"layer_options")
    console_log("resource",resource)

    //todo attempt overcoming cors
//     layer_options.url='http://localhost:8000/sr/'+encodeURIComponent(layer_options.url)
     //check for a legend
    if(service_method._method=="tiledMapLayer" || service_method._method=="dynamicMapLayer" ){

        // todo test tms
        layer_options.tms = false
        // if the last character is a 0
        if (layer_options.url.substring(layer_options.url.length-1) =='0'){
            layer_options.url=layer_options.url.substring(0,layer_options.url.length-1)
        }
        // might need a forward slash
        if (layer_options.url.substring(layer_options.url.length-1) !='/'){
            layer_options.url+="/"
        }
        //filter_manager.load_json(layer_options.url+'legend?f=json',layer_manager.create_legend,_resource_id)
    }

    if (service_method._class=="distortableImageOverlay"){
       console.log(resource);
        
        // Extract the corners using the new helper function
        var cs = getCornersFromGeoJSON(resource["geojson"]);
        url = resource["IIIF"]//to do pass this as the orginal url

        if (cs) {
          console.log(cs);
            // filter_manager.zoom_layer(resource.dcat_bbox);

            // 1. Create the layer
            var layer_obj = L[service_method._class](url, {
                actions: false,
                mode: "lock",
                editable: false,
                corners: cs,
                id: resource.id || resource.layer_id,
               
            });
            // layer_obj.on('add', function() {
            //     var imgElement = layer_obj.getElement();
            //     if (imgElement) {
            //         // The mouse will completely ignore the image now
            //         imgElement.style.pointerEvents = 'none'; 
            //     }
            // });

            layer_obj.on('click', function(e) {
                console.log("Layer clicked!", e.target.options.id);
                L.DomEvent.stopPropagation(e); // Stop the click from triggering the map underneath
            });

            // 2. Force the property explicitly BEFORE it touches the map
            layer_obj._corners = cs;

            // 3. Listen for the image to actually finish loading its pixels
            layer_obj.on('load', function() {
               setTimeout(() => {
                // Grab the current zoom level
                var currentZoom = $this.map.getZoom();
                
                // Jump in one zoom level, completely disabling the animation
                $this.map.setZoom(currentZoom + 1, { animate: false });
                
                // Instantly jump right back to the original zoom level, also without animation
                $this.map.setZoom(currentZoom, { animate: false });
                
            }, 100);
            });

            // 4. Finally, add it to the map
            layer_obj.addTo(this.map);
        } else {
            // We have no coordinates, just show the image in a separate leaflet viewer
            this.show_image_viewer_layer(L[service_method._class](url, { 
                actions: [L.LockAction], 
                mode: "lock", 
                editable: false 
            }));
            
            map_manager.image_map.attributionControl._attributions = {};
            map_manager.image_map.attributionControl.addAttribution(this.get_attribution(resource));
            return;
        }


    }else if(service_method._method=="iiif"){
        this.show_image_viewer_layer(L[service_method._class][service_method._method](url))
         map_manager.image_map.attributionControl._attributions = {};
         map_manager.image_map.attributionControl.addAttribution(this.get_attribution(resource));
        return
    }else if(service_method._method=="AllMaps"){
        var section = section_manager.get_section_details(section_id);

      
        
        this.warpedLayerIndex = this.warpedLayerIndex || {};
        var url = resource[section.annotation_col];
        console_log(resource,section.annotation_col)
        if (url.startsWith('http://') || url.startsWith('https://')) {
            // It's an absolute URL, use it exactly as provided
        } else {
            // It's a relative URL, append it to the current site path
            // .replace(/\/$/, "") safely removes any trailing slash from the base path
            let basePath = (window.location.origin + window.location.pathname).replace(/\/$/, "");
            let relativePath = url.startsWith('/') ? url : '/' + url;
            url = basePath + relativePath;
        }
       
        // store metadata by URL
        var layer_obj = new Allmaps.WarpedMapLayer(url, {pane: `item_${section_id}_${item_id}`});
        console_log(url)
        var warpedLayerIndex_id;
        if (resource.geojson.items && resource.geojson.items.length > 0) {
            warpedLayerIndex_id = resource.geojson.items[0].id;
        } else if (resource.geojson.features && resource.geojson.features.length > 0) {
            warpedLayerIndex_id = resource.geojson.features[0].properties.id;
        } else {
            console.error("Unrecognized AllMaps JSON format:", resource.geojson);
        }

        //console.log("Storing metadata for warped layer:", resource.geojson.features[0].properties.id);
        this.warpedLayerIndex[warpedLayerIndex_id] = {
            section_id,
            item_id,
            resource_obj: resource,
            layer_obj
        };
        
        

        getDominantColorFromWarpedLayer(resource[section.image_col])
        .then(dominant => {
           layer.dominant_color=dominant
        });

    }else if(service_method._method=="" || service_method._method==null){
        //todo - get this from the service
        layer_options.maxZoom= 21
        console_log(service_method,service_method._class,service_method._method)
        var layer_obj =  L[service_method._class](layer_options.url,layer_options)//.addTo(this.map);

    }else if(service_method?._method && service_method._method.indexOf(".")>-1){
        var method_parts=service_method._method.split(".")
        
        var layer_obj =  L[service_method._class][method_parts[0]][method_parts[1]](layer_options.url,layer_options).addTo(this.map);


    }else{
      if (service_method._method=="ajax"){
            var layer_obj = L.layerGroup();
            this.load_ajax(url,layer_obj,"item_"+resource.section_id+"_"+resource._id)
      }else if (service_method._method=="csv"){
           var layer_obj = L.layerGroup();
           this.load_tabular_data(url,layer_obj,_resource_id);
      }else if (service_method._method=="csv_geojson"){
         // check if we have a layer obj already
         var layer_obj=$this.get_layer_obj(section_id+"_"+item_id);
         if(layer_obj){
              //notice layer_obj.layer_obj
             this.show_csv_geojson_data(layer_obj.layer_obj,section_id,item_id,item_ids);
             return
          }else{
             // only create this layer if it doesn't yet exist
              layer_obj = L.featureGroup();
              layer_obj.item_to_layer_id=[];//store an id associating the item with the layer id
              layer_obj.layer_options=layer_options
              console_log("about to call show_csv_geojson_data")
              this.show_csv_geojson_data(layer_obj,section_id,item_id,item_ids);
          }

      }else{
        console_log("Passed in",layer_options)/*filter_manager.get_bounds(resource.locn_geometry),*/ // pass in the bounds
       console_log(service_method._class,service_method._method)
       layer_options.f='json'
       console.log(layer_options)
        var layer_obj =  L[service_method._class][service_method._method](layer_options)//.addTo(this.map);
        console_log(layer_obj)
      }

    }

    try{
       //layer_obj.setBounds(filter_manager.get_bounds(resource.locn_geometry))
        console_log("Success",resource)
    }catch(e){
        console_log(e)
    }

    try{
        layer_obj.on('click', function (e) {
            console.log(e,resource)
          try{
            $this.layer_click(e, _resource_id);
           }catch(e){
                console_log(e)
            }
        });
    }catch(e){
        console_log(e)
    }

    //todo keep reference, update button on load
    // store the resource_obj as a copy for future use
    var type=_type;
     if (_drawing_info){
        if(_drawing_info.renderer?.symbol){
            type=_drawing_info.renderer.symbol.type
        }else{
            console_log("We don't know what this is!!!")
            console_log(_drawing_info)
        }

     }

     var layer = { type:type,"id":section_id+"_"+item_id,"url":url,"layer_obj":layer_obj,"resource_obj":Object.assign({}, resource)}

      // exclude the points layer
      if(layer.id.indexOf("_-1")==-1){
         if(typeof(_z)=="undefined"){
              this.layers.push(layer);
         }else{
            this.layers.splice(_z, 0, layer);
         }
    }
      // update a slim list for sharing only if no programmatically setting a z-index
     if (update_url){
           this.set_layers_list()
     }
     // for ease of access store a layer_id
     layer_obj.layer_id=section_id+"_"+item_id
     layer_obj.id=section_id+"_"+item_id
     //$("."+_resource_id+"_toggle").addClass("progress-bar-striped active progress-bar-animated")
     // update the parent record to show loaded
     //todo only required if we have a parent


     if (resource && typeof(resource.parent)!="undefined"){
          filter_manager.update_parent_but(resource.parent)
     }

     layer_obj.on('load', function (e) {
        console.log("loaded",e.target.id)
        const but_id = `item_${e.target.id}`;
        $this.layer_load_complete(but_id);

        //$this.show_bounds($this.get_layer_obj(this.layer_id).layer_obj.getBounds())

    });

    this.layer_list_change();
  }
  load_tabular_data(url,layer_obj,_resource_id){
   var $this = this;
     $.ajax({
            type: "GET",
            url: url,
            dataType: "text",
            success: function(data) {

                layer_obj.data =  $.csv.toObjects(data.replaceAll('\t', ''))


                console.log(layer_obj)

                $this.layer_load_complete({layer_id:_resource_id})
                layer_manager.show_table_data(_resource_id)
            }
         });

  }
  load_ajax(url, layer_obj, _resource_id) {
    var $this = this;

    $this.create_style_class(_resource_id);
    console_log("AJAX", url);
    $.ajax({
      dataType: "json",
      url: url,
      success: function (data) {
        console_log("AJAX", "Loaded");
        var markers = L.markerClusterGroup();
        var hasMarkers = false;
        var unique_id = 0;

        L.geoJSON(data, {
          onEachFeature: function (feature, layer) {
            var geo = $this.create_geo_feature(
              feature,
              _resource_id,
              layer_obj,
              layer,
              url,
              unique_id++
            );
            if (!geo) return;

            var geomType = feature?.geometry?.type;
            if (geomType === "Point" || geomType === "MultiPoint") {
              markers.addLayer(geo);
              hasMarkers = true;
            } else {
              // Add Polygon, MultiPolygon, and Line geometries directly without clustering
              layer_obj.addLayer(geo);
            }
          }
        });

        if (hasMarkers) {
          layer_obj.addLayer(markers);
        }

        layer_obj.data = data;
        layer_obj.addTo($this.map);

        // Use layer_obj.getBounds() when available, falling back to markers.getBounds()
        var bounds =
          typeof layer_obj.getBounds === "function" && layer_obj.getLayers().length > 0
            ? layer_obj.getBounds()
            : markers.getBounds();
        if (bounds && bounds.isValid()) {
          $this.show_bounds(bounds);
        }

        $this.layer_load_complete( _resource_id);
      }
    }).error(function (e) {
      console_log("Error", e);
    });
  }
  create_style_class(_resource_id){
    // custom points
    var layer_options ={}
    layer_options.color="#ffffff";
    layer_options.fillColor="#0290ce";
    layer_options.weight=1;
    var resource_marker_class = "_marker_class"+_resource_id

    $("<style type='text/css'> ."+resource_marker_class+"{ border: "+layer_options.weight+"px solid "+layer_options.color+"; background-color:"+layer_options.fillColor+";} </style>").appendTo("head");

  }
  create_geo_feature(feature, _resource_id, layer_obj, layer, url, unique_id) {
    var $this = this;

    // Normalize: handle both a single-feature FeatureCollection and a standard GeoJSON Feature
    var targetFeature = feature?.features ? feature.features[0] : feature;
    if (!targetFeature) return;

    var props = targetFeature.properties || {};
    var style = {};

    if (layer_obj.layer_options) {
      style = jQuery.extend(true, {}, layer_obj.layer_options);
    }

    if (props.color && props.color !== "") {
      style.fillColor = props.color;
      style.color = props.color;
      style.fillOpacity = style.fillOpacity ?? 0.4;
      style.weight = style.weight ?? 1.5;
    }

    var extra = "";
    if (props.has_data) {
      extra = 'style="border-color: black;"';
    }

    targetFeature.id = targetFeature.id ?? props.id ?? unique_id;

    var geo = L.geoJSON(targetFeature, {
      pane: _resource_id,
      style: style,
      pointToLayer: function (feat, latlng) {
        return L.marker(latlng, {
          icon: map_manager.get_marker_icon(extra),
          keyboard: true
        });
      },
      onEachFeature: function (feat, lyr) {
        lyr.on('click', function (e) {
          console_log(e);
          map_manager.click_lat_lng = e.latlng;
          layer_manager.lastFocusedMarker = e.target;
          var p = e.target.feature.properties;

          // If it's a catalog item with section_id, open the item card; otherwise open the layer feature popup
          if (typeof p.section_id !== "undefined") {
            var item = filter_manager.get_item(p.section_id, p.id);
            map_manager.popup_show(item);
          } else {
            e.layer = e.target; // match the event structure expected by layer_click
            $this.layer_click(e, _resource_id);
          }
        });
      }
    });

    // Preserve catalog-specific hover/double-click behavior when section_id is present
    if (typeof props.section_id !== "undefined") {
      layer_obj.service = { options: { url: url } };

      geo.on('dblclick', function (e) {
        L.DomEvent.stopPropagation(e);
        L.DomEvent.preventDefault(e);
        layer_manager.add_layer_toggle(0, e.target.options.pane);
      });

      geo.on('mouseover', function (e) {
        filter_manager.show_highlight(0, e.target.options.pane);
      });

      geo.on('mouseout', function (e) {
        map_manager.hide_highlight_feature();
      });
    }

    return geo;
  }
  show_bounds(b){
    map_manager.show_copy_link(b.getWest(),b.getSouth(),b.getEast(),b.getNorth())
  }
  get_attribution(resource){
    return "<a href='javascript:void(0);' onclick=\"filter_manager.show_details('"+resource["id"]+"')\" >"+resource["dct_title_s"]+"</a>"
  }
  layer_click(e, _resource_id) {
    var $this = this;
    if (e.originalEvent) {
      L.DomEvent.stopPropagation(e.originalEvent);
    }

    var cleanId = String(_resource_id).replace(/^item_/, "");

    var clickLatLng = e.originalEvent
      ? map_manager.map.mouseEventToLatLng(e.originalEvent)
      : e.latlng;

    map_manager.layer_clicked = true;
    map_manager.selected_layer_id = cleanId;
    map_manager.click_lat_lng = clickLatLng;
    map_manager.click_x_y = e.containerPoint;

    map_manager.popup_show();

    var layerObj = this.get_layer_obj(cleanId);
    var clickedFeature = e.layer?.feature;
    var clickedId = clickedFeature ? $this.get_object_id(clickedFeature) : null;
    var clickedFeatures = clickedFeature ? [clickedFeature] : [];

    // 1. Extract flat GeoJSON Feature objects
    var allFeatures = [];
    if (layerObj?.layer_obj?.data?.features) {
      allFeatures = layerObj.layer_obj.data.features;
    } else if (typeof layerObj?.layer_obj?.toGeoJSON === "function") {
      var gj = layerObj.layer_obj.toGeoJSON();
      var rawItems = gj.type === "FeatureCollection" ? gj.features : [gj];
      rawItems.forEach(function (item) {
        if (item?.type === "FeatureCollection" && Array.isArray(item.features)) {
          allFeatures.push(...item.features);
        } else if (item?.type === "Feature") {
          allFeatures.push(item);
        }
      });
    }

    // 2. Test point-in-polygon using exact clickLatLng
    if (allFeatures.length > 0 && typeof turf !== "undefined" && clickLatLng) {
      var pt = turf.point([clickLatLng.lng, clickLatLng.lat]);
      var pointInPoly = turf.booleanPointInPolygon || turf.inside;

      var matches = allFeatures.filter(function (f) {
        try {
          var geom = f?.geometry;
          if (!geom) return false;

          if (geom.type === "Polygon") {
            return pointInPoly(pt, f);
          } else if (geom.type === "MultiPolygon") {
            if (turf.booleanPointInPolygon) {
              return turf.booleanPointInPolygon(pt, f);
            }
            return geom.coordinates.some(function (polyCoords) {
              return turf.inside(pt, turf.polygon(polyCoords));
            });
          }
          return false;
        } catch (err) {
          console_log("Turf polygon check error on feature:", f?.properties?.Name, err);
          return false;
        }
      });

      if (matches.length > 0) {
        clickedFeatures = matches;
      }
    }

    // 3. Guarantee the directly clicked small polygon is NEVER dropped and stays Result #1
    if (clickedFeature && clickedId !== null) {
      var alreadyIncluded = clickedFeatures.some(function (f) {
        return $this.get_object_id(f) === clickedId;
      });
      if (!alreadyIncluded) {
        clickedFeatures.unshift(clickedFeature);
      } else {
        clickedFeatures.sort(function (a, b) {
          return ($this.get_object_id(a) === clickedId ? -1 : $this.get_object_id(b) === clickedId ? 1 : 0);
        });
      }
    }

    console_log("Overlapping matches found:", clickedFeatures.length, clickedFeatures);
    map_manager.selected_feature_id = clickedId;
    map_manager.show_popup_details(clickedFeatures);
  }
    get_object_id(_feature){
        // as the objectid might not be consistent between layers, we'll to no consistently determine what it is
        if(!_feature?.id ){
            if( _feature?.properties && _feature.properties?.id){
                 return  _feature.properties.id
            }else{
                return  _feature.properties._id
            }
        }
        return _feature["id"]
  }
  layer_load_complete(but_id){
    console_log("layer_load_complete", but_id);
    const $button = $("." + but_id + "_toggle");

    $button.html(LANG.RESULT.REMOVE);
    $button.removeClass("progress-bar-striped progress-bar-animated");
    $("." + but_id + "_zoom").show();

    // Retrieve the layer object using the but_id (e.g., section_id_item_id)
    const layerId = but_id.replace("item_", "");
    var layer = this.get_layer_obj(layerId);

    // Check if auto-zoom is enabled, checkbox is checked, and we haven't zoomed yet for this layer
    if ($('#toggle_auto_zoom_checkbox').is(':checked') && layer && !layer._hasZoomed) {
        layer._hasZoomed = true; // Mark as zoomed so it won't repeat
        $("." + but_id + "_zoom").click();
    }

    $button.removeClass("btn-primary").addClass("btn-danger");

    // update the map tab
    this.update_layer_count();

    // Show the annotation for this layer and reveal the pencil toggle button.
    console.log(layer)
    //console.log("------------", map_annotation)
    if (layer.resource_obj["IIIF"] && window.map_annotation) {
        const annotationUrl = layer.resource_obj["url"] || null;

        window.map_annotation.showAnnotation(layer.resource_obj["IIIF"], annotationUrl, layer.resource_obj["section_id"], layer.resource_obj["id"]).then(() => {
            $(`#${but_id}_annotation_but`).show();
        });
    }
  }


  show_image_viewer_layer(_layer){
    console.log("Show the layer",_layer)
        var  $this = this
        $("#image_map").width("75%")
        $("#image_map").show();
        update_map_size();

        // remove existing layers
        for (var i in $this.image_layers){
            try{
                image_manager.image_map.removeLayer($this.image_layers[i]);
            }catch(e){
                console.log("Attempting removeLayer",e)
            }
            
        }

         $(".leaflet-spinner").show();
         setTimeout(function(){
             _layer.addTo(image_manager.image_map);
             _layer.on("load",function() {  $(".leaflet-spinner").hide(); });
            $this.image_layers.push(_layer)
         },500);

  }
  get_layer_options(section_id,item_id,url,_drawing_info){

      var layer_options ={
        url: url,
        pane:`item_${section_id}_${item_id}`,
        interactive:true, // to enable cursor and click events on raster images
        bubblingMouseEvents: false,
         maxZoom: 21,
         //useCors:false - causes issue with the service
      }
      var type;
      var symbol;
      var renderer_type
      if (_drawing_info){
          if(_drawing_info.renderer?.symbol){
             symbol = _drawing_info.renderer.symbol
             type = symbol.type
             renderer_type = _drawing_info.renderer.type
          }else{
            if(_drawing_info.renderer?.uniqueValueInfos){
                symbol = _drawing_info.renderer.uniqueValueInfos[0].symbol
                type = symbol.type
                renderer_type ="simple"
            }

          }
          if (_drawing_info && symbol){
            if(renderer_type=="simple"){
              if(symbol.outline || (type == "esriSLS" && symbol.color)){
                var color_arr;
                if (type == "esriSLS"){
                  color_arr= symbol.color
                }else{
                  color_arr= symbol.outline.color
                }

                 layer_options.color = rgbToHex(color_arr[0], color_arr[1], color_arr[2])
                 layer_options.opacity = Number(color_arr[3])/255
                 if (symbol.outline){
                    layer_options.weight = Number(symbol.outline.width)
                 }

                 if(layer_options.opacity==0){
                    layer_options.stroke=false
                 }
             }

             // in the case of polygons the renderer.symbol.color refers to fill
             if(symbol.color && type != "esriSLS"){
                     var color_arr=symbol.color
                     layer_options.fillColor = rgbToHex(color_arr[0], color_arr[1], color_arr[2])
                     layer_options.fillOpacity = Number(color_arr[3])/255

                     if( layer_options.fillOpacity==0){
                        layer_options.fill=false
                     }
                }
                // we are dealing with markers
                var resource_marker_class = "_marker_class"+_resource_id
                if(typeof(layer_options.color)=="undefined"){
                    layer_options.color="#ffffff"
                }
                 if(typeof(layer_options.fillColor)=="undefined"){
                    layer_options.fillColor="#0290ce"
                }

                $("<style type='text/css'> ."+resource_marker_class+"{ border: "+layer_options.weight+"px solid "+layer_options.color+"; background-color:"+layer_options.fillColor+";} </style>").appendTo("head");

                layer_options.pointToLayer = function (geojson, latlng) {
                  return L.marker(latlng, {
                    icon: map_manager.get_marker_icon(resource_marker_class)
                  });
                }

             }

          }
       }
       return layer_options
  }

   get_selected_layer_count(_resource_id){
        var count = 0
        for(var i =0;i<this.layers.length;i++){
            if (this.layers[i].resource_obj?.path){
                var path = this.layers[i].resource_obj.path
                var parent=path.substring(0, path.indexOf(".layer"));
                if (parent==_resource_id){
                   count++
                }
            }
        }
        return count;
   }
   update_layer_count(){
    //add the the layer count to the maps tab

    $("#map_tab .value").text( this.layers.length+1)

   }


  show_table_data(_layer_id){
    console_log("show_table_data",_layer_id)
    //todo check if we already have a table object
    table_manager.get_layer_data(_layer_id)
    analytics_manager.track_event("map_tab","show_table","layer_id",_layer_id)

  }
 show_csv_geojson_data(layer_obj, section_id, id, item_ids) {
    var $this = this;
    var layer_polys=[];// store an array of the layer polygons for use in creating an outline
    if (!$this.map.hasLayer(layer_obj)) {
        layer_obj.addTo($this.map);
    }

    var section = section_manager.json_data[section_id];
    var items_showing = section.items_showing;

    // Create cluster group ONCE
    if (!section.clustered_points) {
        section.clustered_points = L.markerClusterGroup({
          maxClusterRadius: 40,
          spiderfyOnMaxZoom: true,
          showCoverageOnHover: false,
          zoomToBoundsOnClick: false,
          iconCreateFunction: function (cluster) {
            return L.divIcon({
              html: `<div><span>${cluster.getChildCount()}</span></div>`,
              className: 'my-cluster',
              iconSize: L.point(40, 40)
            });
          }
        });
        section.clustered_points.on('clusterclick', function (a) {
          a.layer.spiderfy();
        });

        section.clustered_points.on('spiderfied', function (e) {
            // e.markers is the array of Leaflet markers that were just spread out.
            // Give each one a tabindex so it enters the tab order, then focus the first.
            var icons = e.markers.map(function (m) { return m.getElement(); }).filter(Boolean);
            icons.forEach(function (el) { el.setAttribute('tabindex', '0'); });
            if (icons[0]) { icons[0].focus(); }
        });

        section.clustered_points.on('unspiderfied', function (e) {
            // Remove tabindex so hidden markers don't sit in the tab order.
            e.markers.forEach(function (m) {
                var el = m.getElement();
                if (el) { el.removeAttribute('tabindex'); }
            });
        });

        layer_obj.addLayer(section.clustered_points);
    }

    // reset markers for this call
    section.geojson_markers = [];
    var markers = section.geojson_markers;

    // Clear existing clustered layers
    section.clustered_points.clearLayers();

    $this.create_style_class(section_id);

    var data = section_manager.get_match(section_id);

    // Loop over items to display
    for (var i = 0; i < item_ids.length; i++) {
        var item_id = item_ids[i];

        var item_index = data.findIndex(item => item.id === item_id);
        if (item_index === -1) continue;

            if(typeof(data[item_index].geojson)!="undefined"){
                layer_polys.push(data[item_index].geojson)
            }
            

        var geo = $this.create_geo_feature(
            data[item_index].feature,
            item_id,
            layer_obj,
            false,
            false
        );
        if(geo){// to handle broken geo's
            markers.push(geo);

            // Associate item_id with Leaflet internal layer id
            layer_obj.item_to_layer_id[item_index] = layer_obj.getLayerId(geo);
        }
        // Avoid duplicates
        if (!items_showing.includes(item_id)) {
            items_showing.push(item_id);
        }
    }

    // Re-add fresh markers to the cluster
    section.clustered_points.addLayers(markers);

    // Ensure cluster group is on the map
    if (!layer_obj.hasLayer(section.clustered_points)) {
        layer_obj.addLayer(section.clustered_points);
    }

    // Associate data for map click access
    layer_obj.data = data;

    //show a map oultine
    this.updateMapOutline(layer_polys);
}
   updateMapOutline(collectionArray) {
    // Note: this script is pretty taxing consider an alternate why to show the parimeter
    if (!collectionArray || collectionArray.length === 0) {
        if (layer_manager.outlineLayer) map_manager.map.removeLayer(layer_manager.outlineLayer);
        return;
    }
    // turn the array of FeatureCollections into a flat array of Features
    const allFeatures = collectionArray.flatMap(fc => fc.features);

    
    const validPolygons = allFeatures.filter(f => {
            return f && 
                   f.geometry && 
                   (f.geometry.type === 'Polygon' || f.geometry.type === 'MultiPolygon');
        });

    if (validPolygons.length === 0) return;

    const mergedShape = validPolygons.reduce((acc, feature) => {
            if (!acc) return feature;

            // 'Cleaning' the geometry with buffer(0) is crucial for 
            // Allmaps data to prevent topology errors.
            const poly1 = turf.buffer(acc, 0);
            const poly2 = turf.buffer(feature, 0);

            // Using the 2-argument syntax (safest for Turf v6)
            return turf.union(poly1, poly2);
        }, null);

    // Remove the old layer if it exists
    if (layer_manager.outlineLayer) {
        map_manager.map.removeLayer(layer_manager.outlineLayer);
    }

    // Create the new outline layer
    // We style it with fillOpacity: 0 to only show the border
    layer_manager.outlineLayer = L.geoJSON(mergedShape, {
        interactive: false,
        style: {
        color: "rgba(0, 143, 179, .7)", 
        weight: 3,         
        opacity: 1,        
        fillOpacity: 0,     
        dashArray: "5, 10"  
        }
    }).addTo(map_manager.map);
    if (!$('#filter_bounds_checkbox').is(':checked')){
           if(typeof params['e'] == "undefined"){
              setTimeout(() => {
                // layer_manager.map.fitBounds( section_manager.json_data[section_id].clustered_points.getBounds());
                // skip if auto zoom layer is enabled
                if($('#toggle_auto_zoom_checkbox').prop('checked')!=true){
                    map_manager.map.fitBounds(layer_manager.outlineLayer.getBounds());      
                }
                 
                $(window).resize(run_resize)

                }, 2000);
             }
         }
}
    //
    get_layer_select_html(_layer_id,_change_event,is_table,omit_selected){
        var section_id=0;// make this dynamic
        var title_col = section_manager.json_data[section_id]["title_col"]
        var html=""
        if(_change_event){
            html+="<span>"+LANG.IDENTIFY.IDENTIFY_SELECT_LAYER+"</span>"
        }
        html+="<select "
        if(_change_event){
            html+="onchange='"+_change_event+"(this)'"
        }
        html+=">"

        for(var i =0;i<this.layers.length;i++){
            var skip =false

            var selected =""
            if (this.layers[i].id==_layer_id){
                selected = "selected"
                if (omit_selected){
                    skip=true
                }
            }

            var title = this.layers[i].resource_obj[title_col];
            title = title.clip_text(30)
            if ($.inArray(this.layers[i].type,this.table_types)>-1 || !is_table){
                // omit the selected value if flag set
                if(!skip){
                    html += "<option "+selected+" value='"+this.layers[i].id+"'>"+title+"</option>"
                }

            }
        }
        html+="<select>"

        return html
    }


    add_basemap_control(){

        var $this = this
        var id = "basemap"
        var fill_color =  rgbStrToHex($(".leaflet-container").css("backgroundColor"))

        var html = "<div class='basemap_text'>"+LANG.MAP.BASEMAP_TEXT+"</div><li class='basemap_layer'>"
        html += "<div class='left-div-map' style='width:30%'>"
        html += this.get_base_map_dropdown_html()+"</div>"
        html+= "<div class='stacked-div-map'>"+this.get_slider_html("basemap")+"</div>"
        html += "<div class='stacked-div-map'><div class='color_box'><input type='text' id='"+id+"_base_color' value='"+fill_color+"'/><br/><label for='"+id+"_base_color' >"+LANG.BASEMAP.BACKGROUND+"</label></div>"+"</div>"
         html += "</li>"
         $("#basemap_layer").html(html)
         this.make_slider("basemap_slider",100)
         this.make_color_palette(id+'_base_color')

          this.map.createPane("basemap");
          this.map.getPane("basemap").style.zIndex = 1;



         $('#basemap_layer_dropdown li').on('click', function () {
            if($this.basemap_layer){
                $this.map.removeLayer($this.basemap_layer);
            }
            var val = $(this).attr('value');
            $this.basemap_layer= L.tileLayer(LANG.BASEMAP.BASEMAP_OPTIONS[val].url, {
                maxZoom: 21,       // The map can zoom this far
                maxNativeZoom: 19,
                attribution: LANG.BASEMAP.BASEMAP_OPTIONS[val].attribution,
                pane:"basemap"
            }).addTo($this.map);
           // update the icon
           $("#basemap_layer_img").attr("src", LANG.BASEMAP.BASEMAP_OPTIONS[val].image)
        });
        //todo - allow setting via url params
        // add default layer
        $('#basemap_layer_dropdown li:first-child').trigger("click")
    }
    get_base_map_dropdown_html(){

        var basemaps=LANG.BASEMAP.BASEMAP_OPTIONS
        // get all the basemaps and show the images in a dropdown
        var first_item = basemaps[Object.keys(basemaps)[0]];
        var html=""
        //var html= "<div class='item_title font-weight-bold'>"+LANG.BASEMAP.TITLE+"</div> "
        html+= '<div class="btn-group dropup"><button id="basemap_layer_but" style="float:left;max-height:none;" class="btn btn-primary dropdown-toggle " type="button" data-toggle="dropdown" title="'+LANG.BASEMAP.TIP+'" data-bs-toggle="dropdown" aria-expanded="false">'
        html+='<img id="basemap_layer_img" class="thumbnail_small" src="'+first_item.image+'"/>'
        html+='</button>'
        html+= '<ul id="basemap_layer_dropdown" class="dropdown-menu" style="max-height:250px;overflow:scroll;" aria-labelledby="basemap_layer_but">'
        for(var b in basemaps){

            html+= '<li value="'+b+'"><div><span>'+basemaps[b].title+'</span><a class="dropdown-item"><img alt="'+basemaps[b].title+'" class="thumbnail" src="'+basemaps[b].image+'"/></a></div></li>'
        }
        html+='</ul></div>'
        return html

    }
    convert_text_to_json(text){
        //solr stores the json structure of nested elements as a smi usable string
        // convert the string to json for use!
        // returns a usable json object
        var reg = new RegExp(/(\w+)=([^\s|\[|,|\{|\}]+)/, 'gi');// get words between { and =
        text=text.replace(reg,'"$1"="$2"')

        // find all the {att: instances
        text=text.replace(/({)([^"|{]*)(=)/g,'{"$2"=')

        // and wrap the last attributes that equal something - adding back '='
        text=text.replace(/\s([^=|"|,]*)=/g,'"$1"=')

        // replace any empty strings =,
         text=text.replaceAll(/=,/g,'="",')
         // and empty slots
          text=text.replaceAll(/, ,/g,',')

        // lastly replace the '=' with ':'
        text=text.replaceAll('=',':')

        try {
            return JSON.parse(text)
        } catch(e) {
           console_log("error",e)
           console_log(text)
        }


    }
    set_layers_list(){
       // returns an object with the layer_id and any extra settings for each
       //todo - also keep track of the basemap
        this.layers_list=[]
        for(var i =0;i<this.layers.length;i++){
           var obj = this.layers[i]
          
            this.layers_list.push({
                id:obj["id"],
                });
            }
        save_params()
    }
    layer_list_change(){
        console_log("layer_list_change")

        //update the table manager dropdown
       // table_manager.show_layer_select()
       // map_manager.show_layer_select()

    }
    create_legend(data,_resource_id){
        var html = '<div id="legend_'+_resource_id+'">'
        if(data?.['layers']){
//        console.log(data['layers'])
            for (var i=0;i<data['layers'].length;i++){
                var l = data['layers'][i]
                var layer_name=l.layerName
                layer_name = layer_name.clip_text(15)
                html += '<span class="legend_title">'+layer_name+'</span>'

                for (var j=0;j<l['legend'].length;j++){

                   var label =  l['legend'][j].label.clip_text(16)
                  var id =  l['legend'][j].url
                   html+='<label>'
                   if(l['legend'][j]?.imageData){
                        html+='<img alt="'+label+'" src="data:image/png;base64,'+l['legend'][j].imageData+'" border="0" width="20" height="20" class="legend_symbol">'
                   }else if(l['legend'][j]?.color){
                        var color = l['legend'][j]?.color
                        var class_ = ""
                        if ( l['legend'][j]?.class){
                            class_ = l['legend'][j]?.class
                        }
                        html+='<div alt="'+label+'" style="border-width: 1px;opacity: 0.5;width:20px;height:20px;background:'+color+';border:'+color+';"  class="legend_symbol '+class_+'"></div>'
                   }
                   html+='<span class="legend_label">'+label+'</span></label><br/>'

                }
            }
        }
       html += "</div>"
       $("#legend").append(html)
       $('.legend').show()
    }
    remove_legend(_resource_id){
        $("#legend_"+_resource_id).remove()
        console_log($('#legend').children().length)
        if ( $('#legend').children().length > 0 ) {
            $('.legend').show()
        }else{
            $('.legend').hide()
        }

    }

}
