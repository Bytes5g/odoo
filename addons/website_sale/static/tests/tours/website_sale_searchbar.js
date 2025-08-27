// import { registry } from "@web/core/registry";
import { insertSnippet, registerWebsitePreviewTour } from "@website/js/tours/tour_utils";

registerWebsitePreviewTour(
    "test_searchbar_search_functionality",
    {
        url: "/",
        edition: true,
    },
    () => [
        ...insertSnippet({
            id: "s_searchbar_input",
            name: "Search",
        }),
        
    ]
);
