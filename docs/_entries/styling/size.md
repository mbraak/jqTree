---
title: Size
name: styling-size
---

The rows and the open and close toggler are at least 24px high, and the toggler is at least 24px wide. This is the minimum size for something you click in the Web Content Accessibility Guidelines (2.5.8).

The width of the toggler is the custom property `--jqtree-toggler-size`. The default is `max(24px, 1.5em)`, so the toggler grows with a font larger than 16px. The indentation, the position of the titles and the [tree lines](#styling-tree-lines) follow it.

Set it to the width of a custom [closedIcon](#options-closedicon) or [openedIcon](#options-openedicon) that is wider:

{% highlight css %}
#tree1 {
    --jqtree-toggler-size: 32px;
}
{% endhighlight %}
