import { registry } from "@web/core/registry";
import { BaseImagePopup } from "./base_lightbox_popup";

export class ImagePopUp extends BaseImagePopup {
    static selector = ".o_image_popup:not(.s_image_gallery .o_image_popup)";
    dynamicContent = {
        _root: {
            "t-on-click": this.onClickImg,
        },
    };

    onClickImg(ev) {
        const clickedEl = ev.currentTarget;
        if (this.modalEl || clickedEl.closest("a")) return;

        const clone = clickedEl.cloneNode(true);
        const lightboxTemplate = "website.image.lightbox";

        this.openModal({
            image: clone,
        }, lightboxTemplate);
    }

    onLightboxClick(ev) {
        if (ev.target.nodeName !== 'IMG' && this.modalInstance) {
            this.modalInstance.hide();
        }
    }

}

registry
    .category("public.interactions")
    .add("website.image_popup", ImagePopUp);
