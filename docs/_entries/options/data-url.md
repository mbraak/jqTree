---
title: dataUrl
name: options-data-url
---

Load the node data from this url. The server returns the nodes as json, in the same format as the [data](#options-data) option.

{% highlight js %}
$('#tree1').tree({
   dataUrl: '/example_data.json'
});
{% endhighlight %}

You can also set the **data-url** attribute on the dom element:

{% highlight html %}
<div id="tree1" data-url="/example_data.json"></div>
<script>
    $('#tree1').tree();
</script>
{% endhighlight %}

Or you can use a function. It is called with the node whose children are loaded on demand, or with no node for the whole tree, and returns the url:

{% highlight js %}
$('#tree1').tree({
   dataUrl: function(node) {
       if (node) {
           return '/nodes/' + node.id + '/children.json';
       } else {
           return '/nodes.json';
       }
   }
});
{% endhighlight %}

**The request**

jqTree requests the url with `fetch`:

* A relative url is resolved against the page, like a link.
* The request has an `Accept: application/json` header.
* jqTree adds parameters to the url:
    * `node`: the id of the node, when the children of a node are loaded on demand
    * `selected_node`: the id of the node that will be selected, when the whole tree is loaded and the state saved by [saveState](#options-savestate) has a selected node
    * `_`: a timestamp, so that the browser does not return a cached response
* The browser sends cookies with a request to the same origin, but not to another origin.

Use [dataFilter](#options-datafilter) to change the response before it is loaded, and [onLoadFailed](#options-onloadfailed) to handle an error.

**Setting headers**

Since version 2.0.0, `dataUrl` can't be an object with [jQuery ajax options](https://api.jquery.com/jQuery.ajax/), such as `{ url: '/example_data.json', headers: { ... } }`, and the function can't return one. jqTree does not send extra headers.

To send headers, for example for authentication, load the data yourself and pass it to [loadData](#functions-loaddata):

{% highlight js %}
const $tree = $('#tree1');
$tree.tree({ data: [] });

const response = await fetch('/example_data.json', {
    headers: { Authorization: 'Bearer ...' }
});
$tree.tree('loadData', await response.json());
{% endhighlight %}
