Component({
  properties: {
    product: {
      type: Object,
      value: {}
    },
    compact: {
      type: Boolean,
      value: false
    }
  },

  methods: {
    handleTap() {
      this.triggerEvent('tapcard', {
        product: this.data.product
      });
    }
  }
});
