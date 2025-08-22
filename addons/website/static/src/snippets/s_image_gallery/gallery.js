import {registry} from "@web/core/registry";
import { BaseImagePopup } from "../../interactions/base_lightbox_popup";
import { uniqueId } from "@web/core/utils/functions";

export class Gallery extends BaseImagePopup {
    static selector = ".s_image_gallery:not(.o_slideshow)";

    dynamicContent = {
        "img": {
            "t-on-click": this.onClickImg,
        },
    };

    setup() {
        super.setup();
        this.originalSources = [...this.el.querySelectorAll("img")].map(img => img.getAttribute("src"));
    }

    onClickImg(ev) {
        const clickedEl = ev.currentTarget;
        if (this.modalEl || clickedEl.matches("a > img")) {
            return;
        }

        let imageEls = this.el.querySelectorAll("img");
        const currentImageEl = clickedEl.closest("img");
        const currentImageIndex = [...imageEls].indexOf(currentImageEl);
        imageEls = [...imageEls].map((el, i) => {
            const cloneEl = el.cloneNode(true);
            cloneEl.src = this.originalSources[i];
            return cloneEl;
        });

        const size = 0.8;
        const dimensions = {
            min_width: Math.round(window.innerWidth * size * 0.9),
            min_height: Math.round(window.innerHeight * size),
            max_width: Math.round(window.innerWidth * size * 0.9),
            max_height: Math.round(window.innerHeight * size),
            width: Math.round(window.innerWidth * size * 0.9),
            height: Math.round(window.innerHeight * size),
        };

        const milliseconds = this.el.dataset.interval || false;
        const lightboxTemplate = this.el.dataset.vcss === "002"
            ? "website.gallery.s_image_gallery_mirror.lightbox"
            : "website.gallery.slideshow.lightbox";

        this.openModal({
            images: imageEls,
            index: currentImageIndex,
            dim: dimensions,
            interval: milliseconds || 0,
            ride: !milliseconds ? "false" : "carousel",
            id: uniqueId("slideshow_"),
        }, lightboxTemplate);
    }
}

registry
    .category("public.interactions")
    .add("website.gallery", Gallery);
