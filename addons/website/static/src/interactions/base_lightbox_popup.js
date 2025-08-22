import { Interaction } from "@web/public/interaction";
import { renderToElement } from "@web/core/utils/render";

export class BaseImagePopup extends Interaction {
    setup() {
        this.modalEl = null;
    }

    /**
     * Common method to open modal.
     * @param {Object} context - Custom properties to render template
     * @param {String} templateName - QWeb template to render modal content
     */
    openModal(context, templateName) {
        if (this.modalEl) return;

        this.modalEl = renderToElement(templateName, context);

        this.onModalKeydownBound = this.onModalKeydown.bind(this);
        this.onModalHiddenBound = this.onModalHidden.bind(this);

        this.modalEl.addEventListener("hidden.bs.modal", this.onModalHiddenBound);
        this.modalEl.addEventListener("shown.bs.modal", () => {
            this.onModalShown();
        }, { once: true });

        this.insert(this.modalEl, document.body);

        this.modalInstance = new Modal(this.modalEl, { keyboard: true, backdrop: true });
        this.modalInstance.show();
    }

    onModalShown() {
        // Start interactions on modal content, can override in subclasses
        const container = this.modalEl.querySelector(".modal-body.o_slideshow");
        if (container) {
            this.services["public.interactions"].startInteractions(container);
        }
        this.modalEl.addEventListener("keydown", this.onModalKeydownBound);
    }

    onModalHidden() {
        this.modalEl.classList.add("d-none");
        for (const backdropEl of this.modalEl.querySelectorAll(".modal-backdrop")) {
            backdropEl.remove();
        }
        const container = this.modalEl.querySelector(".modal-body.o_slideshow");
        if (container) {
            this.services["public.interactions"].stopInteractions(container);
        }
        this.modalEl.removeEventListener("keydown", this.onModalKeydownBound);
        this.modalEl.removeEventListener("hidden.bs.modal", this.onModalHiddenBound);
        this.modalEl.remove();
        this.modalEl = null;
        this.modalInstance = null;
    }

    onModalKeydown(ev) {
        // Base escape handler (stop propagation)
        if (ev.key === "Escape") {
            ev.stopPropagation();
            if (this.modalInstance) {
                this.modalInstance.hide();
            }
        }
    }
}
