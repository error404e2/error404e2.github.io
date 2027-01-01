---
title: "Linux的一些网课笔记"
description: "这是linux相关的网课笔记"
pubDate: 2023-10-24
category: "自学"
tags: ["linux"]
---

这是linux相关的网课笔记

### 第二章

## ls命令

[![-lsb9ef9620e056e9be.png](https://img.picgo.net/2023/10/29/-lsb9ef9620e056e9be.png)](https://www.picgo.net/image/hC7oh)

## cd pwd命令

[![-cd-pwd-7d5fa0e8b3356359.png](https://img.picgo.net/2023/10/29/-cd-pwd-7d5fa0e8b3356359.png)](https://www.picgo.net/image/hCh9k)

## 绝对路径和相对路径

[![-abfec3393ab98044.png](https://img.picgo.net/2023/10/29/-abfec3393ab98044.png)](https://www.picgo.net/image/hCPqC)

## 绝对路径和相对路径习题

[![-59a4b72cf732dd42.png](https://img.picgo.net/2023/10/29/-59a4b72cf732dd42.png)](https://www.picgo.net/image/hCJtY)

## mkdir命令

[![mkdir7c248a1a7a20ec54.png](https://img.picgo.net/2023/10/29/mkdir7c248a1a7a20ec54.png)](https://www.picgo.net/image/hCgcw)

## cat more touch 命令

[![kIT2URYAEaSobyw279bee0119005586.png](https://img.picgo.net/2023/10/29/kIT2URYAEaSobyw279bee0119005586.png)](https://www.picgo.net/image/hcLG6)

## cp mv 命令

[![cp-mv-c0c3c97be2b0143a.png](https://img.picgo.net/2023/10/29/cp-mv-c0c3c97be2b0143a.png)](https://www.picgo.net/image/hClYp)

## rm命令

[![rmc47f290da0117ba6.png](https://img.picgo.net/2023/10/29/rmc47f290da0117ba6.png)](https://www.picgo.net/image/hCOUl)

## wc grep 管道符 命令

[![grep-wc2086ee4ff4aa1bf7.png](https://img.picgo.net/2023/10/29/grep-wc2086ee4ff4aa1bf7.png)](https://www.picgo.net/image/hCD2G)

## wc grep 管道符 命令习题

[![f4d4a57ba9a96dcf98d21ce18f48216de5ac8e54ce8df00b.png](https://img.picgo.net/2023/10/29/f4d4a57ba9a96dcf98d21ce18f48216de5ac8e54ce8df00b.png)](https://www.picgo.net/image/hCBG4)  
答案： cat test.txt | grep itcast | wc -l  
       cat test.txt | grep itheima | wc -w

## vim/vi 编辑器

[![vim-2472087dc90e3e3b2.png](https://img.picgo.net/2023/10/30/vim-2472087dc90e3e3b2.png)](https://www.picgo.net/image/hhMUb)  
[![vima8d5525039d70f13.png](https://img.picgo.net/2023/10/30/vima8d5525039d70f13.png)](https://www.picgo.net/image/hhfuK)  
[![vim-c5777deeafb383bb.png](https://img.picgo.net/2023/10/30/vim-c5777deeafb383bb.png)](https://www.picgo.net/image/hhZTA)  
[![vim-c48dc17254c6b8ee.png](https://img.picgo.net/2023/10/30/vim-c48dc17254c6b8ee.png)](https://www.picgo.net/image/hhYtd)  
在debian系统中，没有内置vim编辑器，输入 vim 文件名称 会显示找不到此命令  
可以使用以下命令安装  
sudo apt-get update  
sudo apt-get install vim

### 第三章

## su sudo root权限

[![sudo-su-root705ee0c9e86acdd9.png](https://img.picgo.net/2023/10/30/sudo-su-root705ee0c9e86acdd9.png)](https://www.picgo.net/image/hFAjW)  
如下图所示 debian12系统给用户授予权限  
vim /etc/sudoers  
修改成下图  
 [![sudo9a6d5a62dc5532cd.png](https://img.picgo.net/2023/10/30/sudo9a6d5a62dc5532cd.png)](https://www.picgo.net/image/hF91i)

## 用户和用户组

[![428025621382a17ae7.png](https://img.picgo.net/2023/11/09/428025621382a17ae7.png)](https://www.picgo.net/image/Oz7O6)

## 查看权限控制信息

[![444041e56d63845aa9.png](https://img.picgo.net/2023/11/09/444041e56d63845aa9.png)](https://www.picgo.net/image/OzVbN)  
[![437e304b5f105e5682.png](https://img.picgo.net/2023/11/09/437e304b5f105e5682.png)](https://www.picgo.net/image/OzB9j)  
rwx意义  
[![45c04b4aadd8683d67.png](https://img.picgo.net/2023/11/09/45c04b4aadd8683d67.png)](https://www.picgo.net/image/OzZG4)
