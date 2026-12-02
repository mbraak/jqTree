---
title: Tree lines
name: styling-tree-lines
---

A vertical line runs from the toggler of an open folder down along its children. There is no line when the toggler is to the right of the title, see [buttonLeft](#options-buttonleft).

Set `--jqtree-line-color` to `transparent` to hide the lines:

{% highlight css %}
:root {
    --jqtree-line-color: transparent;
}
{% endhighlight %}

The default color `#d5dbe1` is meant for a white or light background. On a darker background the lines can be hard to see: set `--jqtree-line-color` to a color that is a bit darker than the background:

{% highlight css %}
#tree1 {
    background-color: #ccc;
    --jqtree-line-color: #aaa;
}
{% endhighlight %}
