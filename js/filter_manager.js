class Filter_Manager {
  constructor(properties) {
    //store all the properties passed
    for (var p in properties){
        this[p]=properties[p]
    }

    // store the subset of results for use
    this.subset_data;
    // store the item in the list
    this.page_num;
    // a dictionary of all the filters set
    this.filters={}
    this.mode='data';
    this.sort_str=""
    this.showing_id;// keep track of the current section on display
   }
     init_search_interface(json_data){
        //  called from section manager
        var $this=this
        this.populate_search(json_data)
        $('#list_sort').change(function() {
           $this.show_sorted_results($this.showing_id)
        });

        $("#search").focus();
        $("#search_clear").click(function(){
             if($this.mode=="data"){
                $("#search").val("")
                //back to browse
                $this.add_filter(false,null)
                $this.filter()
                //$this.section_manager.slide_position("browse")
               }else{
                $("#map_search").val("")
               }
        })
        ///--------
        $('input[type=radio][name=search_type]').change(function() {
            $this.mode=this.value
            if(this.value=="data"){
                $("#search").show();
                $("#map_search").hide();
            }else{
                $("#map_search").show();
                $("#search").hide();
            }
        });
        //When searching - all titles are added to the auto
         $("#search_but").click(function(){
            if($this.mode=="data"){
               $this.add_filter(false,[$("#search").val()])
               $this.filter();
               //go to results

            }else{

                $.get($this.place_url, { q: $("#map_search").val() }, function(data) {
                    try{
                        $this.show_place_bounds(data[0].boundingbox)
                        $("#search").val(data[0].display_name)
                    }catch(e){

                    }

              })
            }
        })
        //

       $('#filter_bounds_checkbox').change(
        function(){
             filter_manager.update_bounds_search($(this))
        }
       );
       // create list sort
       var html =""
       for(var o in LANG.SEARCH.SORT_OPTIONS){
            html+=`<option value="${o}">${LANG.SEARCH.SORT_OPTIONS[o].name}</option>`
       }
       $("#list_sort").html(html)

       if(this.params && Object.keys(this.params[0]).length!=0){
       setTimeout(() => { 
        this.set_filters();
        this.filter();

       } , "500");
       }
    // add 'enter' key support for bootstap - default is just space bar
    $(document).on('keydown', '.form-check-input', function(e) {
            // Check if the key pressed is Enter (13) or Space (32)
            if (e.which === 13) {
                $(this).click(); 
                e.preventDefault(); // Prevents page jumping when hitting Space
            }
        });
        $(document).on('keydown', '.chip_x', function(e) {
            // Check if the key pressed is Enter (13) or Space (32)
            if (e.which === 13 || e.which === 32 ) {
                $(this).click(); 
                e.preventDefault(); // Prevents page jumping when hitting Space
            }
        });
        
        $("#filter_reset").hide();
    }
    handle_point_search(lat,lng) {
        if(layer_manager.point_marker){
            layer_manager.map.removeLayer(layer_manager.point_marker);
        }

        layer_manager.point_marker = L.marker([lat, lng]).addTo(layer_manager.map);

 
        // Add as a filter
        this.add_filter("Point", [`${lat.toFixed(4)}, ${lng.toFixed(4)}`]);

        this.filter();
    }
    clear_spatial_filters(){
        if(layer_manager.point_marker){
            layer_manager.map.removeLayer(layer_manager.point_marker);
            layer_manager.point_marker = null;
        }
    }
    update_bounds_search(){
        if ($('#filter_bounds_checkbox').is(':checked')){
            var b =layer_manager.map.getBounds()
            //search lower-left corner as the start of the range and the upper-right corner as the end of the range
            filter_manager.add_filter("Bounds",[b._southWest.lat.toFixed(3),b._southWest.lng.toFixed(3),b._northEast.lat.toFixed(3),b._northEast.lng.toFixed(3)])
        }else{
           //Remove bound filter
           this.remove_filter('Bounds')
        }
        this.filter()
    }
    getYear(dateString) {
        // 1. Look for the first 4-digit number (e.g., 1864, 1973, 1952)
        
        try{
            const fourDigitMatch = dateString.match(/\b\d{4}\b/);
            if (fourDigitMatch) {
                return parseInt(fourDigitMatch[0], 10);
            }
        }catch(e){
            console.log(dateString, "ERROR PARSING DATE")
        }
        return null;
    }
    show_date_search(all_data){
        //date search
        var dates=[];
       
        for (var i=0;i<all_data.length;i++){
            var section_id=all_data[i]?.section_id
            if(typeof section_id !== 'undefined' && Number.isFinite(section_id)){
                var section =section_manager.json_data[all_data[i]?.section_id]
                var col="_dates"//section?.year_start_col
                let year = this.getYear(String(all_data[i][col]));
                if(year){ 
                    dates.push(year)
                }

            }
            
        }
        dates= dates.sort();

        $('#filter_date_checkbox').change(
            function(){
              filter_manager.delay_date_change(col);
            }
        );


        $("#filter_start_date").change( function() {
            filter_manager.delay_date_change(col)

        });
        $("#filter_end_date").change( function() {
          filter_manager.delay_date_change(col)
        });
        // create the range slider
        var values = [dates[0],dates[dates.length-1]]
         $("#filter_start_date").val(values[0])
         $("#filter_end_date").val(values[1])

        $("#Date__Search_slider .filter_slider_box").slider({
            range: true,
            min: values[0],
            max: values[1],
            values:values,
            slide: function( event, ui ) {

               $("#filter_start_date").val(ui.values[0])
               $("#filter_end_date").val(ui.values[1])
               filter_manager.delay_date_change(col)

               var $checkbox = $("#filter_date_checkbox");
               console.log("DATe change")
                if ($checkbox.length > 0) {
                    $checkbox.prop("checked", true);
                    $checkbox.trigger('change');
                }

         }

         
        })

    }
    delay_date_change(col){
        var $this=this
        // prevent multiple calls when editing filter parameters
        if(this.timeout){
            clearTimeout(this.timeout);
        }
        this.timeout=setTimeout(function(){
              $this.update_date_filter(col)
              $this.timeout=false

        },500)
     }
     //todo add date filtering
    update_date_filter(col){
          //Add date filter
         if ($('#filter_date_checkbox').is(':checked')){
            var start =$("#filter_start_date").val()
            var end = $("#filter_end_date").val()

            this.add_filter(col, [start,end])
            this.filter();

         }else{
           this.remove_filter(col)
           this.filter();

        }
    }
     show_place_bounds(b){
        var sw = L.latLng(Number(b[0]), Number(b[2])),
            ne = L.latLng(Number(b[1]), Number(b[3])),
            bounds = L.latLngBounds(sw, ne);
            map_manager.map_zoom_event(bounds)

            map_manager.show_copy_link(b[2],b[0],b[3],b[1])
            // so search by point
           //filter_manager.handle_point_search(e.latlng.getCenter()); 
  }
    update_results_info(num){

        $(".total_results").text(LANG.RESULT.FOUND+" "+num+" "+LANG.RESULT.RESULTS)
        $(".spinner-border").hide();

        setTimeout(() => { run_resize()} , "500");
//        console.log("run resize")
    }
    populate_search(data){
       // to make it easy to select a dataset, an autocomplete control is used and populated based on entered values
       var $this = this
       this.subset=[]
        // loop over the data and add 'value' and 'key' items for use in the autocomplete input element
       for (var i=0;i<data.length;i++){
            // inject and if for access
            var title_col=data[i]['title_col'];
             var section_name=data[i]['section_name'];
            for (var j=0;j<data[i].all_data.length;j++){
                var item=data[i].all_data[j]
                this.subset.push({
                label: item[title_col], //+" ("+section_name+")",
                value: i+"_"+j
                 })

            }
        }
      $( "#search" ).autocomplete({
          source: this.subset,
          minLength: 0,
          select: function( event, ui ) {
                event.preventDefault();

                $("#search").val(ui.item.label)//.substring(0,ui.item.label.indexOf("(")-1));
                $("#search_but").trigger("click")
                $('#toggle_hidden_checkbox').prop("checked",true);
                $('#toggle_hidden_checkbox').trigger("change");
            },
        focus: function(event, ui) {
            event.preventDefault();
           // $("#search").val(ui.item.label);
        }

      });
      $(document).on("keydown", "#search", function(e) {
            if(e.keyCode==13){
                $("#search_but").trigger("click")
            }
        })

//      this.show_results()
//
//      //update counts
//      this.update_results_info(this.subset_data.length)
    }

      add_filter(_id, value, labels=null){
        console_log("add_filter with a chip", _id, value);
        if (_id == false){
            _id = LANG.SEARCH.CHIP_SUBMIT_BUT_LABEL;
            // add text to the search field
            $("#search").val(value);
        }
       
        // remove the __ to get the clean display/filter key
        var id = _id.replaceAll("__", " ");
        // set the filters value
        this.filters[id] = value;
        console_log("And the filters are...", this.filters);

        // create text for filter chip
        var text_val = "";
        if (value != null) {
            if ($.isNumeric(value[0]) && value.length <= 2 && _id != LANG.SEARCH.CHIP_SUBMIT_BUT_LABEL) {
                text_val = value[0] + " - " + value[1];
            } else {
                if (labels) {
                    text_val = labels.join(", ");
                } else {
                    text_val = value.join(", ");
                }
            }
            if (id == "_dates") {
                id = LANG.SEARCH.CHIP_DATE_LABEL;
            }
        }

        // First arg: DOM-safe ID with "__" | Second arg: human-readable label with spaces
        this.show_filter_selection(id.replaceAll(" ", "__"), id + ": " + text_val);

        if (value == null) {
            this.remove_filter(id.replaceAll(" ", "__"));
        }
    }
     show_filter_selection(_id,text){
        // create chips with the selected property and values
        var obj =this
        var ext = "__chip"
        var id =_id+ext

        //create a list of selected filters to easily keep track
        var html=`<div class='chip blue lighten-4' id='${id}' ><span class='chip-text'>${text}</span><a class='bi bi-x btn chip_x' tabindex="0" role="button" aria-label="Remove filter"></a></div>`
        //if exists update it
        if($( "#"+id ).length) {
            $( "#"+id +" span").html(text)
        }else{
            $("#filter_box").append(html)
        }

       //set remove functionality
       $("#"+id+" a").click(function(){
            console_log($(this).parent().attr("id"))
            var id=$(this).parent().attr("id")
            var _id= id.substring(0,id.length-ext.length)
            //remove the visual
             obj.reset_filter(_id)
             obj.remove_filter(_id)
             obj.filter();

       })
    }
    reset(){
        // clears the form
        for (var id in this.filters) {
            // Convert back to the ID format used in the DOM (with __)
            let domId = id.replaceAll(" ", "__");
            this.reset_filter(domId);
            this.remove_filter(domId);
        }
        $("#search").val("");
        this.filters = {};
        this.filter();

  }
    set_filters(){
        var select_item =true
        //loop over all the set url params and set the form
        
            Object.entries(this.params[0]).forEach(([a, val]) => {

                console_log(a, val)
                
                var id = a.replaceAll(" ", "__");
                this.set_filter(id,val)
                // make exception for page
                if (a=='p'){
                    this.filters[id]=val
                    this.page_num=Number(val)
                    select_item =false
                }else{
                    this.add_filter(a,val)
                }
        });

        //this.filter(select_item)
        if(!select_item){
            //use the page_num to go to the param page
            this.go_to_page(0)
        }

    }
    set_filter(id,list){
     
     if(id=='Bounds'){
        $("#filter_bounds_checkbox").prop("checked", true);
     }else if(id == LANG.SEARCH.CHIP_SUBMIT_BUT_LABEL){
        $("#search").val(list[0])
     }else if(list.length>1 && $.isNumeric(list[0])){
        //check if numeric
        $("#"+id+'_slider .filter_slider_box').each(function(){
            $(this).slider( 'values', [ list[0], list[1] ] );
            //set handle values
            $("#"+$(this).attr("id")+"_handle0").text(list[0])
            $("#"+$(this).attr("id")+"_handle1").text(list[1])

            $("#filter_start_date").val(list[0])
            $("#filter_end_date").val(list[1])
            $("#filter_date_checkbox").prop("checked", true);
        });

     }else{
        list.forEach(function(val) {
            $("#" + id + " input[type='checkbox'][value='" + val + "']").prop("checked", true);
        });
     }
  }
      reset_filter(id){
        // take the id (maybe dropdown or slider) and remove the selection
        //TODO - make this more specific to variable type (i.e numeric vs categorical)

        $("#"+id+" input").prop('checked', false);
        if(id=="Date__Search"){
            //excelption for custom date search
             $("#filter_date_checkbox").prop('checked', false);
        }else if(id=="Bounds"){
            //exception for custom bounds search
             $("#filter_bounds_checkbox").prop('checked', false);
        }
       //console.log("reset filter ",id)
        // $("#"+id+'_slider').each(function(){
        //   var options = $(this).slider( 'option' );

        //   $(this).slider( 'values', [ options.min, options.max ] );
        // });
}
     remove_filter(_id){
        var id = _id.replaceAll("__", " ");
        delete this.filters[id]
        //remove filter selection
        this.remove_filter_selection(_id)

        if(id === "Point"){
            this.clear_spatial_filters();
        }
    }
    remove_filter_selection(_id){
       $("#"+_id+"__chip").remove()
    }
    filter(section_id){
        var subset = []; // This will now hold a flat list of items that passed filters
        
        // Determine loop range: if section_id is provided, only filter that section
        var start = section_id ? section_id : 0;
        var end = section_id ? section_id + 1 : this.section_manager.json_data.length;
        if(section_id){
            //allow filtering results from a single section
            start = section_id;
            end = section_id + 1;
        }
        
        // Array to hold scored items when text search is active: { item: obj, score: number }
        var scored_subset = [];
        var text_search_active = false;
        var search_term = "";

        for (var i = start; i < end; i++) {
            let section = this.section_manager.json_data[i];
            let section_data = section.all_data;
            
            for (var j = 0; j < section_data.length; j++) {
                // compare each to the filter set to create a subset
                var meets_criteria = true; // a boolean to determine if the item should be included
                var item_search_score = 0;

                var obj = section_data[j];
                for (var a in this.filters){
                    if (a == LANG.SEARCH.CHIP_SUBMIT_BUT_LABEL) {
                        text_search_active = true;
                        var raw_search_term = this.filters[a][0].toLowerCase();
                        
                        // Normalize search term by stripping out literal quotes
                        var search_term = raw_search_term.replace(/["']/g, "").trim();

                        // --- FULLY SCALABLE DYNAMIC FIELD WEIGHTS ---
                        var field_weights = {};
                        const configuredWeights = APP_CONFIG?.search?.field_weights || {};

                        // Map configuration keys to the section's specific column names dynamically
                        for (var weightKey in configuredWeights) {
                            // e.g., if weightKey is 'title', check if section has a 'title_col' property
                            var sectionColNameCol = section[weightKey + '_col']; 
                            
                            if (sectionColNameCol) {
                                field_weights[sectionColNameCol] = configuredWeights[weightKey];
                            }
                        }

                        var matched_in_fields = false;

                        // 1. Evaluate explicit field weights dynamically
                        for (var col_key in field_weights) {
                            if (col_key && obj[col_key]) {
                                var raw_field_val = String(obj[col_key]).toLowerCase();
                                var clean_field_val = raw_field_val.replace(/["']/g, "");
                                
                                if (clean_field_val.indexOf(search_term) !== -1) {
                                    item_search_score += field_weights[col_key];
                                    matched_in_fields = true;
                                }
                            }
                        }

                        // 2. Evaluate remaining row data
                        var raw_obj_str = JSON.stringify(omitKeys(obj, ['resource_obj', 'Reference URL'])).toLowerCase();
                        var clean_obj_str = raw_obj_str.replace(/["']/g, ""); 
                        if (clean_obj_str.indexOf(search_term) !== -1) {
                            if (!matched_in_fields) {
                                item_search_score += 0.25;
                            }
                        } else {
                            if (item_search_score === 0) {
                                meets_criteria = false;
                            }
                        }

                    }else if (a=='Bounds'){
                        var bounds_col = section.geojson_col;
                        if(obj?.[bounds_col]){
                            try{
                                const geojson = obj[bounds_col];
                                const poly1 = turf.polygon(geojson.features[0].geometry.coordinates);
                                const b = layer_manager.map.getBounds();
                                const sw = b.getSouthWest();
                                const ne = b.getNorthEast();
                                const poly2 = turf.polygon([[
                                    [sw.lng, sw.lat],  // southwest
                                    [sw.lng, ne.lat],  // northwest
                                    [ne.lng, ne.lat],  // northeast
                                    [ne.lng, sw.lat],  // southeast
                                    [sw.lng, sw.lat]   // back to southwest to close
                                ]]);

                            if (!turf.booleanIntersects(poly1, poly2)){
                                meets_criteria = false;
                            }
                            }catch(e){

                            }
                        }else{
                            // no coordinates
                            meets_criteria = false;
                        }
                    }else if (a=='Point'){
                        var bounds_col = section.geojson_col;

                        if(obj?.[bounds_col]){
                        try{
                                const geojson = obj[bounds_col];
                                const poly = turf.polygon(geojson.features[0].geometry.coordinates);

                                const b = this.filters[a][0].split(",");
                                if (!turf.booleanPointInPolygon(turf.point([b[1], b[0]]), poly)){
                                    meets_criteria = false;
                                }
                            }catch(e){
                                meets_criteria = false;
                            }
                        }else{
                            meets_criteria = false;
                        }
                   } else if (a!='p'){
                        if ($.isNumeric(this.filters[a][0])){
                            //we are dealing with numbers - check range
                            if (obj[a] < this.filters[a][0] || obj[a] > this.filters[a][1]){
                                meets_criteria = false;
                            }
                        }else{
                            // match elements
                            if ($.isArray(obj[a])){
                                // loop over filters array checking if its in object attribute array
                                for(var k = 0; k < this.filters[a].length; k++){
                                    if ($.inArray(this.filters[a][k], obj[a]) == -1){
                                        meets_criteria = false;
                                    }
                                }
                            }else{
                                if ($.inArray(obj[a], this.filters[a]) == -1){
                                    meets_criteria = false;
                                }
                            }
                        }
                    }
                }
                
                if (meets_criteria == true){
                    if (text_search_active) {
                        scored_subset.push({ item: obj, score: item_search_score });
                    } else {
                        subset.push(obj);
                    }
                }
            }
        }

        // If text search was performed, sort results by score descending (highest weighted first)
        if (text_search_active) {
            scored_subset.sort(function(a, b) {
                return b.score - a.score;
            });
            subset = scored_subset.map(entry => entry.item);
        }

        // be sure to set the filter_manager params for setting filters during menu regeneration
        this.params = [this.filters];
        console_log("params were set", this.filters);
        
        // keep track of the subset for sorting
        this.subset_data = subset;
        this.show_sorted_results(subset);
        this.update_facet_filters(subset);

        section_manager.slide_position("results");

        if(Object.keys(this.filters).length > 0){
            $("#filter_reset").show();
        }else{
        $("#filter_reset").hide();
        }
    }
    add_filter_watcher(){
        var $this=this;
        // watch at the filter list level
        $('.filter_list').change( function() {
           var id = $(this).attr('id')
            // create a new list of selected values
           var vals=[]
           $(this).find(":checked").each(function() {
                vals.push($(this).val())
                //var text =  $(this).parent().contents()
//                .filter(function () { return this.nodeType === 3; }) // text nodes only
//                .text().trim();
//                vals.push( text)

           })
           if(vals.length==0){
                vals=null
           }
           console_log("add_filter_watcher",$(this).attr('id'),vals)
           $this.add_filter($(this).attr('id'),vals,
           $(this).find(":checked").map(function(){ return $this.get_checkbox_label(this) }).get());
           $this.filter()
        });
        // toggle reveal filter categories
         $('.toggle-label').on('click', function (e) {
            e.preventDefault();

            const targetId = $(this).attr('for');
            const $target = $('#' + targetId);
            const $arrow = $(this).find('.arrow');

            $target.slideToggle(250);
            $arrow.toggleClass('rotate');
          });

    }
    //---
     create_filter_values(section,all_data,filter_cols,year_start_col,year_end_col){
        // set variables to assist with grouping and filtering
        // a group allows a way to show a whole bunch of features at the same time.
        //todo add col grouping


        // year_start_col and year_end_cols allow a way to show change over time
        var years=[]
        for (var i=0;i<all_data.length;i++){
            if(year_start_col){
               years.push(Number(all_data[i][year_start_col]))
            }
            if(year_end_col && all_data[i][year_end_col]){
                 years.push(Number(all_data[i][year_end_col]))
            }
        }
        years.sort()
        section.start=years[0]
        section.end=years[years.length-1]
    }
    //--
     generate_filters(_data,filter_cols){
        // create a list of all the unique values
        // then create controls to allow users to filter items
        // these controls will update their counts when filters are selected
        $("#filters").empty()
        var $this=this;
        // create a catalog of all the unique options for each of attributes
        this.catalog={}
        // create a separate obj to track the occurrences of each unique option
        this.catalog_counts={}
       // allow mapping the search key to a different value
        this.catalog_keys={}
        for (var i=0;i<_data.length;i++){
            var obj = _data[i];

            if (this.is_parent_record(obj)) {
                continue;
            }

            //for (var a in obj){// use instead if we want to filter on all
            for (var j in filter_cols){
                a=filter_cols[j]
                this.catalog_keys[a]=[]

               //start with a check for numeric
               if ($.isNumeric(obj[a])){
                obj[a]=parseInt(obj[a])
               }
               // see if we have an array
               if ($.isArray(obj[a])){
                    // need to add all the array items into the catalog
                    for (var j = 0; j<obj[a].length;j++){
                        this.add_to_catalog(a,(obj[a][j]|| "").trim())
                    }
               }else{
                    this.add_to_catalog(a,obj[a])
               }

            }

        }
        // sort all the items
        // create controls - Note column names are used for ids - spaces replaced with '__'
         for (var a in this.catalog){
                // join with counts and sort by prevalence
               var catalog_and_counts=[]
               for(var j=0;j<this.catalog[a].length;j++){
                    catalog_and_counts.push([this.catalog_counts[a][j],this.catalog[a][j]])
               }

                catalog_and_counts.sort(function (a, b) {
                    if (a[0] === b[0]) {
                        return 0;
                    }
                    else {
                        return (a[0] > b[0]) ? -1 : 1;
                    }
                });
               // now extract the values
               this.catalog[a]=[]
               this.catalog_counts[a]=[]
               for(var j=0;j<catalog_and_counts.length;j++){
                    this.catalog[a].push(catalog_and_counts[j][1])
                    this.catalog_counts[a].push(catalog_and_counts[j][0])
               }

               // check for translation so we can provide a better key than value
               var has_translation=false
                if (a in LANG.FACET) {
                    has_translation = LANG.FACET[a]
                }
               if(has_translation){
                   // loop over the values and assign a user friendly key
                   for(var j=0;j<this.catalog[a].length;j++){
                        try{
                            this.catalog_keys[a].push(has_translation[this.catalog[a][j]].title)
                        }catch(e){
                            this.catalog_keys[a].push(this.catalog[a][j])
                        }
                   }
                }
               // generate control html based on data type (use last value to workaround blank first values)
               if (this.catalog[a].length>0 && $.inArray(a,$this.omit_filter_item)==-1){
                if( $.isNumeric(this.catalog[a][this.catalog[a].length-1])){
                    console.log("Create range slider",a)
                    //create a range slider for numbers - https://jqueryui.com/slider/#range
                     this.catalog[a] = this.catalog[a].filter(item => item !== null);
                     var min = Math.min.apply(Math, this.catalog[a]);
                     var max = Math.max.apply(Math, this.catalog[a]);

                     $("#filters").append(this.get_range_slider(a,min,max))
                     //to allow  fine-tuning - add min and max values
                     var ext="_slider"
                     $("#"+a.replaceAll(" ", "__")+ext).slider({
                      range: true,
                      min: min,
                      max: max,
                      values: [ min, max ],
                      change: function( event, ui ) {
                        var id = $(this).attr('id')
                        var _id= id.substring(0,id.length-ext.length)
                        //set handle values
                        $("#"+id+"_handle0").text(ui.values[ 0 ])
                        $("#"+id+"_handle1").text(ui.values[ 1 ])
                        //add the filter
                        $this.add_filter(_id,ui.values)
                        $this.filter()
                      },
                      slide: function( event, ui ) {
                        var id = $(this).attr('id')
                        var _id= id.substring(0,id.length-ext.length)
                        //set handle values
                        $("#"+id+"_handle0").text(ui.values[ 0 ])
                        $("#"+id+"_handle1").text(ui.values[ 1 ])
                      }

                    });
                    // add reference to input element to bind update
                }else{

                    $("#filters").append(this.get_multi_select(a,this.catalog[a],this.catalog_counts[a],this.catalog_keys[a],this.has_multiple_multi_select))
                    this.has_multiple_multi_select=true;
                }
           }
         }
    }
    add_latest_filter(data,col){
        // 1. Clone the array and sort it descending by parsed 'Date created'
        var sortedRecords = data.slice().sort(function(a, b) {
            return parse_date(b[col]) - parse_date(a[col]);
        });
        
        // 2. Extract the top 10 entries
        var top10 = sortedRecords.slice(0, 10);
        
         $("#filters").append(this.get_multi_select("Latest",[],[],[],true))
         var $select = $("#Latest");

        // // 3. Append them dynamically to the element
        top10.forEach(function(record) {
            // Fallback options depending on your record schema keys (e.g., title, name)
            var displayTitle = record.Title.clip_text(30);
            var optionText = displayTitle + " (" + record["Date created"] + ")";
            $select.append(`<a href="#" onclick="filter_manager.select_item(${record.section_id},'${record._id}')">${optionText}</a><br/>`);
        });

    }
    add_to_catalog(col,val){
        if(typeof(this.catalog[col])=="undefined"){
               this.catalog[col]=[val]
               this.catalog_counts[col]=[1]
            }else{
                //populate with any new value
                var array_index=$.inArray(val,this.catalog[col])
                if (array_index==-1){
                    this.catalog[col].push(val)
                    this.catalog_counts[col].push(1)
                }else{
                    this.catalog_counts[col][array_index]+=1
                }
            }
    }
        /**
     * Returns true if a record is a parent wrapper record.
     * Parent records contain a populated "children" field.
     */
    is_parent_record(item) {
        return item?.children && String(item.children).trim() !== "";
    }

    /**
     * Count only actual records (exclude parent wrappers).
     */
    get_actual_record_count(data) {
        return data.filter(item => !this.is_parent_record(item)).length;
    }
     get_multi_select(id,options,counts,keys,collapsed){

        var html=""
        var rotate=""
        var content_hidden=""
        if(collapsed){
            rotate="rotate" 
            content_hidden="content-hidden"           
        }

        var _id = id.replaceAll(" ", "__");
        html+="<label class='form-label  toggle-label' for='"+_id+"'>"+id+"<span class='arrow "+rotate+"'></span></label>"
       
        html+="<div class='form-group filter_list "+content_hidden+"' name='"+_id+"' id='"+_id+"' >"
        for (var o in options){
       // console.log(o)
            var val = options[o];

            var text=options[o];
            if(keys && keys.length>0){
                text=keys[o]
            }
            if(text==""){
                text=LANG.SEARCH.BLANK
            }
            var count = ""
            if (counts){
               count = counts[o]
            }
            html+='<label class="list-group-item d-flex justify-content-between list-group-item-action">'
            html+='<span><input class="form-check-input me-1 align-left" type="checkbox" value="'+val+'">'+text+'</span>'
            html+='<span class="badge bg-primary rounded-pill">'+count+'</span></label>'
        }

        html+=" </div>"
        html+="<div class='toggle-label-line'></div>"
        return html

    }
     get_range_slider(id,min,max){
        var _id = id.replaceAll(" ", "__");
        var html=""
        html+="<label class='form-label' for='"+_id+"'>"+id+"</label>"
        html+="<div id='"+_id+"_slider' class='slider-range'><div id='"+_id+"_slider_handle0' class='ui-slider-handle'>"+min+"</div><div id='"+_id+"_slider_handle1' class='ui-slider-handle'>"+max+"</div>"
        html+="</div>"
        return html
    }

    //-----------
    show_section(section_id){
        var $this=this
        var section_id=section_id.replaceAll('section_id_', '')
        var data = $this.section_manager.get_match(section_id)

        var item_ids=[]

         var items_showing=$this.section_manager.json_data[section_id].items_showing
         if($('#'+"section_id_"+section_id).is(':checked')){
            for (var i=0;i<data.length;i++){
                if(data[i]?.feature){
                    if($.inArray( data[i]._id, items_showing)==-1){
                        item_ids.push(data[i]._id);
                    }else{
                        console.log("ALREADY IN ARRAY ",data[i]._id)
                    }
                }
            }
         }else{
            // we are hiding, take all showing features
            item_ids= [...items_showing]
         }
          //$this.show_items(parent_id,item_ids);
//         console.log("FIT THE BOUNDS ..........")
         if(!$this.has_earth_param){
         //layer_manager.map.fitBounds(layer_manager.layers[layer_manager.layers.length-1].layer_obj.getBounds());
         }
         $this.has_earth_param=false
    }
list_results(section_id = null) {
    var $this = this;
    $this.showing_id = section_id;
    $this.filters = {}; // Reset filters

    var combined_data = [];
    var master_filter_cols = [];

    if (section_id !== null) {
        // --- EXISTING BEHAVIOR: Single Section ---
        var section = $this.section_manager.json_data[section_id];
        combined_data = $this.section_manager.get_match('section_id_' + section_id);
        master_filter_cols = section.filter_cols;
        
        // Generate filters for just this section
        $this.generate_filters(combined_data, master_filter_cols);
       
    } else {
        // --- NEW BEHAVIOR: Multiple Datasets (Aggregate) ---
        // Loop through all sections and combine their data
        for (var i = 0; i < $this.section_manager.json_data.length; i++) {
            var section = $this.section_manager.json_data[i];
            var section_data = $this.section_manager.get_match('section_id_' + i);
            
            // Add items to combined list and ensure they know their section_id
            section_data.forEach(item => {
                item.section_id = i; 
                combined_data.push(item);
            });

            // Merge filter columns
            master_filter_cols = [...new Set([...master_filter_cols, ...section.filter_cols])];
        }
       
        // Generate filters based on the combined pool of data
        $this.generate_filters(combined_data, master_filter_cols);

         console_log("section?.latest_col",section?.latest_col)
        if (section?.latest_col) {
            console_log("Create the latest")
            $this.add_latest_filter(combined_data, section.latest_col);
        }
    }

    $this.add_filter_watcher();
    
    // Sort and display the results
    // We pass combined_data regardless of whether it's one section or all
    $this.sort_data(combined_data);
}
    show_sorted_results(section_id){
       //take the subset and short by title

        if(!this.subset_data){
            this.subset_data=this.section_manager.json_data[section_id].all_data
        }
        this.sort_data(this.subset_data)
    }
    sort_data(data,sort_col){
        console_log("sort_data")
        if(!sort_col){
            // use the default if none is provided
            sort_col="_sort_col"

        }

        var sort_option=$('#list_sort').val()

        var sorted_data= [...data]

       if (["NEWEST","OLDEST"].includes(sort_option)) {
            sort_col = "Date"
           // TITLE_ASC
           sorted_data= sorted_data.sort((a,b) => (a[sort_col] > b[sort_col] ) ? 1 : ((b[sort_col]  > a[sort_col] ) ? -1 : 0))
           if (sort_option=='NEWEST'){
              sorted_data.reverse()
           }
        }else if (["TITLE_ASC","TITLE_DESC"].includes(sort_option)) {
            sort_col = "Title"
           // TITLE_ASC
           sorted_data= sorted_data.sort((a,b) => (a[sort_col] > b[sort_col] ) ? 1 : ((b[sort_col]  > a[sort_col] ) ? -1 : 0))
           if (sort_option=='TITLE_DESC'){
              sorted_data.reverse()
           }
        }else if (["LARGEST","SMALLEST"].includes(sort_option)) {
            sort_col = "area"
            // TITLE_ASC
            sorted_data = sorted_data.sort((a, b) => Number(a[sort_col]) - Number(b[sort_col]))
            if (sort_option=='LARGEST'){
                sorted_data.reverse()
            }
        }

        this.show_results(sorted_data)
        if(sorted_data.length>0){
            var section_id= sorted_data[0].section_id

            this.show_items(section_id,sorted_data)
        }

    }
    show_items(section_id,data){
        /*
        section_id: Section id
        data: the data to show
        */

         var item_ids=[]
        // update the item_ids array to include all the items to show
        for (var i=0;i<data.length;i++){
                if(data[i]?.feature){
                    item_ids.push(data[i]._id);
                }
            }

        layer_manager.toggle_layer(section_id,-1,"csv_geojson",false,false,-1,item_ids)
         
   }

    zoom_item(_id,item_id){
          var data = this.section_manager.get_match('section_id_'+_id)
            for (var i=0;i<data.length;i++){
                if(item_id==data[i]._id){
                    if(data[i]?.feature){
                      map_manager.map_zoom_event(L.geoJSON(data[i].feature).getBounds())
                    }

                    break
                }

            }
    }
    click_item(_id,item_id){
          var data = this.section_manager.get_match('section_id_'+_id)
            for (var i=0;i<data.length;i++){
                if(item_id==data[i]._id){
                    if(data[i]?.feature){
                        console.log(data[i].feature)
                           // map_manager.map_click_event(L.geoJSON(data[i].feature).getBounds().getCenter())
                           // map_manager.show_popup_details(data[i].feature.features)
                         map_manager.click_lat_lng=L.geoJSON(data[i].feature).getBounds().getCenter()
                         map_manager.popup_show(data[i].feature.features[0])
                    }

                    break
                }

            }
    }

    get_child_ids(data,list){
        //loop over the filtered data and if a child id exists - add it to the array
         var children =[];

         for (var i=0;i<data.length;i++){

           if(list.includes(data[i]._id)){
                // note we are checking the parent "children" values against the the child '_id'
                // this ._id value is only unique per collection
                children.push(data[i]._id)
           }
         }
         return children
    }
    get_add_button(section_id,item_id){
        // A reusable button group that shows the add button
        var text = LANG.RESULT.ADD
        var _class ="btn-primary"
         var id = "item_"+section_id+"_"+item_id;
         var item = this.get_item(section_id,item_id);
         var func ="layer_manager.add_layer_toggle"
         var section=section_manager.get_section_details(section_id)
         //console.log(section_id,item_id,item)
        // check if the layer has been added
        if(layer_manager.is_on_map(section_id+"_"+item_id)){
            _class ="btn-danger"
            text = LANG.RESULT.REMOVE
        }
        let button_text = "<button type='button' id='"+id+"_toggle' class='btn "+_class+" "+id+"_toggle' onclick='"+func+"("+section_id+",\""+item_id+"\")'>"+text+"</button>"
        // if the item doesn't have something mappable, show the view button
        if(item[section.geojson_col]==""){
         text = LANG.RESULT.VIEW
         var iiif_url = item["IIIF"];
         var func ="image_manager.show_image"
         var title = this.get_safe_text(item[section.title_col]); 
         var ref_url = item["Reference URL"]
         button_text = `<button type="button" class="btn ${_class} view_but" onclick="${func}(\`${iiif_url}\`, \`${title}\`, \`${ref_url}\`, \`${item_id}\`, \`${item.georeference || ''}\`)">${text}</button>`
        }

        if(item?.child_ids && item.child_ids.length>0){
            text = this.get_parent_text(section_id,item_id)
            func="filter_manager.show_layers"
            button_text = "<button type='button' id='"+id+"_toggle' class='btn "+_class+" "+id+"_toggle' onclick='"+func+"("+section_id+",\""+item_id+"\")'>"+text+"</button>"

        }

       return button_text+""
        +"<button type='button' class='btn btn-primary "+id+"_zoom' style='display:none;' onclick='layer_manager.zoom_layer(\""+section_id+"\",\""+item_id+"\")'>"+LANG.RESULT.ZOOM+"</button>"
    }
    get_parent_text(section_id,item_id){
        var item = this.get_item(section_id,item_id);
        var displayed=0

        // we need to get the count of the children that are on the map
         for (var i=0;i<item.child_ids.length;i++){
            if(layer_manager.is_on_map(section_id+"_"+item.child_ids[i])){
                displayed+=1
            }
         }

        return LANG.RESULT.ADD+" - "+displayed+"/"+item.child_ids.length
    }
    update_parent_but(section_id,item_id){
        // when a child layer is added, update the parent text to reflect the number of children on the map
        if(item_id){
            var id = "item_"+section_id+"_"+item_id;
            $("."+id+"_toggle").html(this.get_parent_text(section_id,item_id));

        }
    }

    //--
    show_results(sorted_data){
         
         // hide all the items
         var $this = this;
         var item_ids = [];
         var parent_ids = []; // empty list to store the parents to prevent repeat display
         var recordCounter = 1; // <-- Running index aligned with actual record count

         // the sorted data could be a mix of items from multiple sections
         var html = '<ul class="list-group">';

         // if parents has only one child, just show the child (it should have all the parent metadata)
         for (var i = 0; i < sorted_data.length; i++){
            var item = sorted_data[i];
            var section = section_manager.get_section_details(item.section_id);

            item.child_ids = []; // keep track of the filtered child ids
            item_ids.push(item._id);
            var items_showing = section.items_showing;

            var section_id = item.section_id;
            var but_id = "item_" + section_id + '_' + item._id + "_toggle";
            var no_show = false; // used to prevent repeat parents from displaying

            // if the item has a parent = swap it for the parent
            if (typeof(item.parent_id) != "undefined" && item.parent_id != ""){

               // check that the parent id is not in the list of parent_ids
               if (!parent_ids.includes(item.parent_id)){
                    // store the parent id to prevent future parents from being displayed
                    parent_ids.push(item.parent_id);
                } else {
                    no_show = true;
                }
                let parent = section.parents[item.parent_id];
                // store filtered children in the parent
                if (typeof(parent["children"]) != "undefined" && parent["children"] != ""){
                     parent.child_ids = this.get_child_ids(sorted_data, parent["children"].split(","));
                 }
                // update the item to be the parent - only if there are more than 1 children
                if (parent.child_ids.length > 1){
                    item = parent;
                } else if (parent["children"].split(",").length == 1){
                    // preserve the parent title if there is only one child period
                    item[section.title_col] = parent[section.title_col];
                }
             }

            if (!no_show){
                // skip adding the parent if it is an empty parent wrapper
                if (this.is_parent_record(item) && item.child_ids.length == 0){
                    continue;
                }

                // Determine single number vs. range ("3-5")
                var numLabel = "";
                if (item.child_ids && item.child_ids.length > 1){
                    var endNum = recordCounter + item.child_ids.length - 1;
                    numLabel = `${recordCounter}-${endNum}. `;
                    recordCounter = endNum + 1;
                } else {
                    numLabel = `${recordCounter}. `;
                    recordCounter += 1;
                }

                // show the item in the results
                var item_html = '<li class="list-group-item list-group-item-action" onmouseover="filter_manager.show_highlight('+section_id+',\''+item._id+'\');" onmouseout="map_manager.hide_highlight_feature();">';

                item_html += '<a href="#" class="two-line-ellipsis" onclick="filter_manager.select_item('+section_id+',\''+item._id+'\')"><span class="fw-bold text-muted">' + numLabel + '</span>' + item[section.title_col] + '</a>';
                item_html += "<div class='item_text_sm'>Date:<b> " + item[section.date_col] + "</b></div>";

                item_html += "<div class='item_text_sm'>Creator:<b> " + item[section.creator_col] + "</b></div> <div class=\"results-buttons\">";
                 
                item_html += this.get_add_button(section_id, item._id);

                if ($.inArray(item.type, layer_manager.table_types) > -1){
                    item_html += "<button type='button' class='btn btn-primary right_but' onclick='layer_manager.show_table_data(\""+section_id+"_"+item._id+"\")'><i class='bi bi-table'></i></button>";
                }

                // if the record has no children
                if (item.child_ids.length == 0 && item[section.download_col] != ''){
                    item_html += '<button type="button" class="btn btn-primary" onclick="download_item(\''+item[section.download_col]+'\')">'+LANG.RESULT.DOWNLOAD+'</button>';
                }
                item_html += '<button type="button" class="btn btn-success" onclick="filter_manager.select_item('+section_id+',\''+item._id+'\')">'+LANG.RESULT.DETAILS+'</button>';
                item_html += "</div>";
                item_html += "</li>";

                html += item_html;
            }
        }
        html += "</ul>";

        $("#results_view").html(html);

        $('#results_scroll').animate({
            scrollTop: 0
        }, 1000);
        
        // Calculate the actual number of records by excluding parent wrappers
        $this.update_results_info(
            $this.get_actual_record_count(sorted_data)
        );
    }
    //
   show_layers(section_id,item_id,_child_id){
         // create a panel allowing the individual layers to be added
        // the thumbnail should be shown along with the name
        var $this=this;
        var title_col=$this.section_manager.json_data[section_id]["title_col"];

        // Assume other metadata is the same - todo populate this child record metadata from parent records
        var item = this.get_item(section_id,item_id);
        
 
        // If the array is empty but the raw children string exists, populate the array
        if ((!item.child_ids || item.child_ids.length === 0) && item.children) {
            item.child_ids = String(item.children).split(",");
        }
        // ----------------------

        var section=section_manager.get_section_details(section_id)
        var html=""
        html+='<div class="item_title">'+item[section.title_col]+"</div>";// add the title column
        html+='<div class="details-buttons">'+'<button type="button" class="btn btn-success" onclick="filter_manager.select_item('+section_id+',\''+item._id+'\');" >Details</button>'+"</div>";
        html+= '<ul class="list-group"' +'">'

        for (var i=0;i<item.child_ids.length;i++){
            console_log("getting child ", item.child_ids[i])
            console_log(section_id, this.get_item(section_id,item.child_ids[i]))
            var child = this.get_item(section_id,item.child_ids[i]);
           if (!child) {
                console.warn(`Child with ID ${item.child_ids[i]} not found.`);
                continue; 
            }

           const thumb_url = child?.[section?.image_col] ?? "";
           const iiif_url = child?.["IIIF"] ?? "";
            html += '<li id="'+item.child_ids[i]+'_item" class="list-group-item list-group-item-action" onmouseover="filter_manager.show_highlight('+section_id+',\''+item.child_ids[i]+'\');" onmouseout="map_manager.hide_highlight_feature();">'

            html+='<div class="breakable">'+child[section.title_col]+"</div>";// add the title column
            html+="<div class='item_text_sm'>Date:<b> "+child[section.date_col]+"</b></div>"


            html+='<div class="details-buttons">'+this.get_add_button(section_id,item.child_ids[i])
            if(child[section.download_col]!=''){
            html+='<button type="button" class="btn btn-primary" onclick="download_item(\''+child[section.download_col]+'\')">'+LANG.RESULT.DOWNLOAD+'</button>'
            }
            html+='<button type="button" class="btn btn-success" onclick="filter_manager.select_item('+section_id+',\''+item.child_ids[i]+'\',true);" >Details</button>'
            html+="</div>";
            html+='<div class="item_thumb_container"><img class="item_thumb" src="'+thumb_url+'" alt="'+strip_html(item[section.description_col])+'"></div>'
            if (child.type=="AllMaps" || (child.type=="image" &&  child.geojson!="")){

                var title = this.get_safe_text(child[section.title_col]);
                html+='<a href="javascript:void(0);" onclick="image_manager.show_image(\''+iiif_url+'\',\''+title+'\',\''+child["Reference URL"]+'\',\''+child["id"]+'\',\''+child["georeference"]+'\');">'+LANG.DETAILS.IMAGE_VIEW+'</a>'+"<br/>";

            }

            html+="</li>";
        }
        html+="</ul>";
        $("#layers_view").html(html)
        $this.section_manager.slide_position("layers");
        if(_child_id){
            // scroll to child position
            setTimeout($this.scroll_to_element_in_container("#layers_wrapper", "#"+_child_id+'_item'), 500);

        }
    }
    scroll_to_element_in_container(_container, _target) {
        var container = $(_container);
        var target = $(_target);

        if (!container.length || !target.length) return;

        var images = container.find('img');
        var totalImages = images.length;
        var loadedImages = 0;

        if (totalImages === 0) {
            doScroll();
            return;
        }

        images.each(function () {
            if (this.complete) {
            loadedImages++;
            if (loadedImages === totalImages) doScroll();
            } else {
            $(this).on('load error', function () {
                loadedImages++;
                if (loadedImages === totalImages) doScroll();
            });
            }
        });

        function doScroll() {
            var scrollToPos = target.offset().top 
            - container.offset().top 
            + container.scrollTop();

            container.animate({ scrollTop: scrollToPos }, 600);
        }
        }
    //
    get_item(_id,item_id){
        var data = this.section_manager.get_match('section_id_'+_id)
        var item;
        for (var i=0;i<data.length;i++){
                if(item_id==data[i]._id){
                    return data[i]
                }
         }
         // if the object can not be found - it's likely a parent
        return section_manager.get_section_details(_id).parents[item_id]

    }
    select_item(section_id,item_id,is_child){
        analytics_manager.track_event("side_bar","show_details","layer_id",`${section_id}_${item_id}`)
        // use the id of the csv
         var item= this.get_item(section_id,item_id)
         var section=section_manager.get_section_details(section_id)
        
        // If the sidebar was collapsed (e.g. user closed it on mobile), open it first
        // so the details panel is actually visible.
        var sidebar = document.getElementById('side_bar');
        if (sidebar && sidebar.classList.contains('collapsed')) {
            sidebar.classList.remove('collapsed');
            update_side_bar_icon();
        }
        
        // allow for parent level records
        // and child level records
        // todo - in the case of child records, we should populate the parent and layers panels
        var pos = "details";
        if( is_child){
            pos="child";
        }
        //
        this.show_details(item,section,pos+'_view')
       
        section_manager.slide_position(pos)
         this.display_resource_id = section_id+"_"+item_id;
         save_params()
    }
    get_safe_text(title){
         var safe_title = title
                .replace(/\\/g, '\\\\')
                .replace(/'/g, '\\x27')
                .replace(/"/g, '&quot;');
        return safe_title;
    }
    show_details(item,section,_elm){
        // @param match: a json object with details (including a page path to load 'path_col')
        //create html details to show
       
        var section_id = item.section_id;
        var item_id=item._id;
        var record_id =section_id+"_"+item_id

        var thumb_url=item[section.image_col]
        item[section.title_col]
        var iiif_url = item["IIIF"];

        var title = this.get_safe_text(item[section.title_col])

        var html=''
        html+='<div class="item_title">'+item[section.title_col]+"</div>";// add the title column
        html+="<div class='details-buttons' >"+this.get_add_button(section_id,item_id)
        if(item.child_ids.length==0 && item[section.download_col] !=''){
            html+='<button type="button" class="btn btn-primary" onclick="download_item(\''+item[section.download_col]+'\')">'+LANG.RESULT.DOWNLOAD+'</button>'
          }
        html+='<button type="button" class="btn btn-primary"  data-record-id="\''+record_id+'\'" title="Copy Permalink" onclick="copy_record_permalink(\''+record_id+'\')"><i class="bi bi-link"></i></button>'
        html+="</div>"
        html+='<div class="item_thumb_container"><img class="item_thumb" src="'+thumb_url+'" alt="'+strip_html(item[section.description_col])+'"></div>';

        if(item?.child_ids && item.child_ids.length==0 && item.type=="AllMaps"){
            html+='<a href="javascript:void(0);" onclick="image_manager.show_image(\''+iiif_url+'\',\''+title+'\',\''+item["Reference URL"]+'\',\''+item_id+'\',\''+item["georeference"]+'\');">'+LANG.DETAILS.IMAGE_VIEW+'</a>'+"<br/>";
        }
        var _show_cols =  section.show_cols
        if (typeof DEBUGMODE !== 'undefined' && DEBUGMODE) {
            _show_cols= Object.keys(item)
        }
        console.log("show details",item)
        for (var k = 0; k < _show_cols.length; k++) {
            var col_name =_show_cols[k];
            var link = item[col_name];

            if (link !== undefined && link !== null && link !== "") {
                if ((typeof link === 'string' || link instanceof String) && link.indexOf("http") == 0) {
                    link = "<a href='" + link + "' target='_blank'>" + link + "</a>";
                }
                html += "<div class='meta-item'><span class='fw-bold'>" + col_name + "</span><br/>" + link + "</div>";
            }
        }
        if(item?.[section.map_tiles_col]){
            html+="<div class='meta-item'><span class='fw-bold'>"+LANG.DETAILS.MAP_TILES+"</span> "
            html+=`<a href="https://github.com/GeospatialCentroid/historic_map_explorer/blob/main/add_tile_map_qgis.md" target="_blank">
            <img src="images/qgis-svgrepo-com.svg" alt="QGIS instructions" style="width: 15px; height: 15px; vertical-align: middle;">
            </a>`
            html+=`<a href="https://github.com/GeospatialCentroid/historic_map_explorer/blob/main/add_tile_map_agol.md" target="_blank">
            <img src="images/arcgis-online-svgrepo-com.svg" alt="AGOL instructions" style="width: 15px; height: 15px; vertical-align: middle;">
            </a><br/>`
            html+='<input class="readonly_input" type="text" value='+item[section.map_tiles_col]+'>'
            html+="</div>"
        }


        $("#"+_elm).html(html)
    }
   show_highlight(section_id,item_id,_no_fill){
        var item= this.get_item(section_id,item_id)
        var section=section_manager.get_section_details(section_id)
        if(item?.[section.geojson_col]){
            map_manager.show_highlight_geo_json(item[section.geojson_col],_no_fill);
        }
   }
   get_checkbox_label(checkbox){
    // Return the visible label text for a checkbox (ignores badge)
    return $(checkbox)
        .closest("label")
        .find("span")
        .first()
        .contents()
        .filter(function () { return this.nodeType === Node.TEXT_NODE; })
        .text()
        .trim();
}

update_facet_filters(subset) {
        var $this = this;
        // Filter out parent wrapper records just like generate_filters() does
        var actualRecords = subset.filter(item => !this.is_parent_record(item));

        // Tally occurrences of each facet value across the current filtered subset
        var subsetCounts = {};
        for (var col in this.catalog) {
            subsetCounts[col] = {};
        }

        for (var i = 0; i < actualRecords.length; i++) {
            var obj = actualRecords[i];
            for (var col in this.catalog) {
                var rawVal = obj[col];
                if (Array.isArray(rawVal)) {
                    for (var j = 0; j < rawVal.length; j++) {
                        var v = (rawVal[j] || "").trim();
                        subsetCounts[col][v] = (subsetCounts[col][v] || 0) + 1;
                    }
                } else {
                    var v = $.isNumeric(rawVal) ? String(parseInt(rawVal)) : String(rawVal ?? "");
                    subsetCounts[col][v] = (subsetCounts[col][v] || 0) + 1;
                }
            }
        }

        // Update each facet group in #filters
        for (var col in this.catalog) {
            var domId = col.replaceAll(" ", "__");
            var $group = $("#" + domId);
            if (!$group.length) continue;

            // Skip numeric range sliders and custom 'Latest' links
            if ($group.hasClass("slider-range") || domId === "Latest") continue;

            var visibleCount = 0;

            $group.find("label.list-group-item").each(function () {
                var $label = $(this);
                var $input = $label.find("input[type='checkbox']");
                var val = String($input.val());
                var count = subsetCounts[col][val] || 0;

                // Update the pill badge count
                $label.find(".badge").text(count);

                // Keep the item visible if it matches the subset OR is currently checked
                if (count > 0 || $input.is(":checked")) {
                    $label.removeClass("d-none").addClass("d-flex");
                    visibleCount++;
                } else {
                    $label.removeClass("d-flex").addClass("d-none");
                }
            });

            // Hide the entire facet header & divider if zero options remain in this category
            var $header = $("label.toggle-label[for='" + domId + "']");
            var $divider = $group.next(".toggle-label-line");
            if (visibleCount === 0) {
                $header.hide();
                $group.hide();
                $divider.hide();
            } else {
                $header.show();
                $divider.show();
                // Respect collapsed state when restoring visibility
                if (!$group.hasClass("content-hidden")) {
                    $group.show();
                }
            }
        }
    }

}