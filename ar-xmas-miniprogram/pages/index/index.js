Page({
  data: { sb: 24 },
  onLoad: function () {
    try {
      const sys = wx.getSystemInfoSync();
      this.setData({ sb: (sys.statusBarHeight || 24) });
    } catch (e) { /* ignore */ }
  },
  goNaked: function () { wx.navigateTo({ url: '/pages/naked/naked' }); },
  goAR: function () { wx.navigateTo({ url: '/pages/ar/ar' }); }
});
