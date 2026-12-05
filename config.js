// js/config.js
const APP_CONFIG = {
    search: {
        // Define weights by logical type. You can easily add more here later 
        // (e.g., "creator": 0.6, "subject": 0.4) without touching filter_manager.js
        // Note wieght followed by '_col' will need to be defined in the app.csv file to be included
        field_weights: {
            title: 1.0,
            description: 0.5,
            creator: 0.75
        }
    },

    // URL of the annotation CSV.
    // Columns required: 'id' (matches the IIIF image identifier) and
    // 'annotation' (Allmaps Georeference Annotation JSON string).
    annotation_csv_url: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vR-cWFvv-JYNl0T6fxwS5-fKbpFM9qVYTqcRD7r2VvwqzG1kyvx_dnS2NuWe7NcKzPb_eEbYU36aC8X/pub?gid=0&single=true&output=csv'
};