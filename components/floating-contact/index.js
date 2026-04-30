const store = require('../../utils/store');
const cloudStore = require('../../utils/cloud-store');

const POSITION_KEY = 'chuqi.floatingContact.position';
const EDGE_GAP = 12;
const MOVE_THRESHOLD = 6;

Component({
  data: {
    wechat: '',
    left: 0,
    top: 0,
    ready: false
  },

  lifetimes: {
    attached() {
      this.dragState = {
        dragging: false,
        moved: false,
        suppressTap: false,
        startX: 0,
        startY: 0,
        startLeft: 0,
        startTop: 0,
        width: 0,
        height: 0,
        windowWidth: 0,
        windowHeight: 0
      };
      this.refreshWechat();
      this.initPosition();
    }
  },

  pageLifetimes: {
    show() {
      this.refreshWechat();
    }
  },

  methods: {
    initPosition() {
      const systemInfo = wx.getSystemInfoSync();
      const ratio = systemInfo.windowWidth / 750;
      const defaultWidth = 220 * ratio;
      const defaultHeight = 96 * ratio;
      const savedPosition = wx.getStorageSync(POSITION_KEY) || {};
      const windowWidth = systemInfo.windowWidth;
      const windowHeight = systemInfo.windowHeight;

      this.dragState.windowWidth = windowWidth;
      this.dragState.windowHeight = windowHeight;
      this.dragState.width = defaultWidth;
      this.dragState.height = defaultHeight;

      const maxLeft = Math.max(EDGE_GAP, windowWidth - defaultWidth - EDGE_GAP);
      const maxTop = Math.max(EDGE_GAP, windowHeight - defaultHeight - EDGE_GAP);
      const left = this.clamp(
        typeof savedPosition.left === 'number' ? savedPosition.left : maxLeft,
        EDGE_GAP,
        maxLeft
      );
      const top = this.clamp(
        typeof savedPosition.top === 'number' ? savedPosition.top : (windowHeight - defaultHeight - 46 * ratio),
        EDGE_GAP,
        maxTop
      );

      this.setData({
        left,
        top,
        ready: true
      });

      wx.nextTick(() => {
        this.measureCapsule();
      });
    },

    measureCapsule() {
      const query = this.createSelectorQuery();
      query.select('.floating-contact').boundingClientRect();
      query.exec((res) => {
        const rect = res && res[0];
        if (!rect) {
          return;
        }

        this.dragState.width = rect.width;
        this.dragState.height = rect.height;
        this.correctPositionWithinViewport();
      });
    },

    correctPositionWithinViewport() {
      const maxLeft = Math.max(EDGE_GAP, this.dragState.windowWidth - this.dragState.width - EDGE_GAP);
      const maxTop = Math.max(EDGE_GAP, this.dragState.windowHeight - this.dragState.height - EDGE_GAP);
      const left = this.clamp(this.data.left, EDGE_GAP, maxLeft);
      const top = this.clamp(this.data.top, EDGE_GAP, maxTop);

      if (left !== this.data.left || top !== this.data.top) {
        this.setData({
          left,
          top
        });
      }
    },

    clamp(value, min, max) {
      return Math.min(Math.max(value, min), max);
    },

    async refreshWechat() {
      try {
        this.setData({
          wechat: await cloudStore.getContact()
        });
      } catch (error) {
        this.setData({
          wechat: store.getContact()
        });
      }
    },

    handleTouchStart(event) {
      const touch = event.touches && event.touches[0];
      if (!touch) {
        return;
      }

      this.dragState.dragging = true;
      this.dragState.moved = false;
      this.dragState.startX = touch.clientX;
      this.dragState.startY = touch.clientY;
      this.dragState.startLeft = this.data.left;
      this.dragState.startTop = this.data.top;
    },

    handleTouchMove(event) {
      if (!this.dragState.dragging) {
        return;
      }

      const touch = event.touches && event.touches[0];
      if (!touch) {
        return;
      }

      const deltaX = touch.clientX - this.dragState.startX;
      const deltaY = touch.clientY - this.dragState.startY;

      if (Math.abs(deltaX) > MOVE_THRESHOLD || Math.abs(deltaY) > MOVE_THRESHOLD) {
        this.dragState.moved = true;
      }

      const maxLeft = Math.max(EDGE_GAP, this.dragState.windowWidth - this.dragState.width - EDGE_GAP);
      const maxTop = Math.max(EDGE_GAP, this.dragState.windowHeight - this.dragState.height - EDGE_GAP);
      const left = this.clamp(this.dragState.startLeft + deltaX, EDGE_GAP, maxLeft);
      const top = this.clamp(this.dragState.startTop + deltaY, EDGE_GAP, maxTop);

      this.setData({
        left,
        top
      });
    },

    handleTouchEnd() {
      if (!this.dragState.dragging) {
        return;
      }

      this.dragState.dragging = false;

      if (this.dragState.moved) {
        const snappedLeft = this.getSnappedLeft(this.data.left);
        this.dragState.suppressTap = true;
        this.setData({
          left: snappedLeft
        });

        wx.setStorageSync(POSITION_KEY, {
          left: snappedLeft,
          top: this.data.top
        });

        setTimeout(() => {
          this.dragState.suppressTap = false;
          this.dragState.moved = false;
        }, 80);
      }
    },

    getSnappedLeft(currentLeft) {
      const maxLeft = Math.max(EDGE_GAP, this.dragState.windowWidth - this.dragState.width - EDGE_GAP);
      const middle = this.dragState.windowWidth / 2;
      const currentCenter = currentLeft + this.dragState.width / 2;
      return currentCenter < middle ? EDGE_GAP : maxLeft;
    },

    copyWechat() {
      if (this.dragState.suppressTap || this.dragState.moved) {
        return;
      }

      const wechat = this.data.wechat;
      wx.setClipboardData({
        data: wechat,
        success: () => {
          wx.showToast({
            title: '微信号已复制',
            icon: 'none'
          });
        }
      });
    }
  }
});
