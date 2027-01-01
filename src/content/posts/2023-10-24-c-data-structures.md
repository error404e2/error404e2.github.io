---
title: "c语言为基础的数据结构总结的一点笔记"
description: "这是安予在数据结构方面总结的笔记~"
pubDate: 2023-10-24
category: "C"
tags: ["大学笔记"]
---

这是安予在数据结构方面总结的笔记~

### 第一章 导论

## 算法和算法分析1

思考：什么才是算法，如何判断算法的优劣？

简单来说，算法就是求解方法的一个描述

[![aef9b829b6698ffb0b4ce4c627fe63aecdc2df3d9a2d766f.png](https://img.picgo.net/2023/12/14/aef9b829b6698ffb0b4ce4c627fe63aecdc2df3d9a2d766f.png)](https://www.picgo.net/image/p09D2)

算法的特性主要有五点：

[![966ab615ec3fb7515548aa54041f6591db9d4f241932d7c9.png](https://img.picgo.net/2023/12/14/966ab615ec3fb7515548aa54041f6591db9d4f241932d7c9.png)](https://www.picgo.net/image/p0mam)

简单来说，判断算法优劣主要以计算时间，占用内存大小这几个方面来判断

[![0e56b02f1b7ea38a5205b86f9233df519b3a47f9edb3660d.png](https://img.picgo.net/2023/12/14/0e56b02f1b7ea38a5205b86f9233df519b3a47f9edb3660d.png)](https://www.picgo.net/image/p0pdJ)

判断算通常由事先判断和事后判断，通常我们建议使用事先判断，事先判断是对代码本身进行判断

事后判断有个严重的弊端，算法效率不仅仅跟代码本身逻辑有关系，也和软硬件水平有关，因此如果使用事后判断的话，可能会有严重误差

[![9355d8609033686facc72e32d37c2987d688117b76dded2d.png](https://img.picgo.net/2023/12/14/9355d8609033686facc72e32d37c2987d688117b76dded2d.png)](https://www.picgo.net/image/p0xTd)  
事前判断的方法如下图所示

[![d3d8bc4cc6de818d5d9d5b9c09c4519507d3d6790e82c543.png](https://img.picgo.net/2023/12/14/d3d8bc4cc6de818d5d9d5b9c09c4519507d3d6790e82c543.png)](https://www.picgo.net/image/pNoHb)

这是事前判断的例子

让我们思考一个问题

下面这个代码究竟执行了多少次？

```c
#include <stdio.h>
int main(void){
    int i=0;
    int cnt++；
    for(i=0;i<n;i++){
        cnt++;
    }
    return 0;
}
```

答案是for语句执行了n+1次，但for语句块的代码只执行了n次

这是因为for语句需要多执行一次才能跳出循环

[![83c7540ec303543b3cf8ffab409b274b50936e96d49b2cf6.png](https://img.picgo.net/2023/12/14/83c7540ec303543b3cf8ffab409b274b50936e96d49b2cf6.png)](https://www.picgo.net/image/pNWDM)

这是稍微复杂了一点的例题

[![2f776d7f0fd67c662.png](https://img.picgo.net/2023/12/14/2f776d7f0fd67c662.png)](https://www.picgo.net/image/pNUmC)

这是事前判断时间复杂度的计算方法

如下所示

将所有语句执行次数加起来，然后让参数无限接近于0，利用微积分的等价的思想

[![04a93c6cb3b478f7e33dd61c9a327ecddc80e029503e1c32.png](https://img.picgo.net/2023/12/14/04a93c6cb3b478f7e33dd61c9a327ecddc80e029503e1c32.png)](https://www.picgo.net/image/pNykc)

总结，事前判断的精髓就是找到执行次数最多的语句，然后判断执行次数即可

时间复杂度是由嵌套最深层的语句决定的

[![93e0ab556a22739e713cbd5fa04b2e3cf13902b99f5d3d69.png](https://img.picgo.net/2023/12/14/93e0ab556a22739e713cbd5fa04b2e3cf13902b99f5d3d69.png)](https://www.picgo.net/image/pNNFY)

下面是一些算法的时间复杂度

[![32ab03cf101f0505b6ce4550315cac91064ef051761f3390.png](https://img.picgo.net/2023/12/14/32ab03cf101f0505b6ce4550315cac91064ef051761f3390.png)](https://www.picgo.net/image/pN0zy)

### 第二章 线性表

## 线性表的定义和特点

如下图，线性表的组成如下

[![696bd8f3f115f6f64a012d5df41b160de42ac6e95d7192f1.png](https://img.picgo.net/2023/12/14/696bd8f3f115f6f64a012d5df41b160de42ac6e95d7192f1.png)](https://www.picgo.net/image/pUmId)

## 案例引入

如下图，可以看到线性表可以用数组来实现

[![c6f2c34d9d3f6c0d9c48d6bd3b02888671db429fda589fa9.png](https://img.picgo.net/2023/12/14/c6f2c34d9d3f6c0d9c48d6bd3b02888671db429fda589fa9.png)](https://www.picgo.net/image/pU3BA)

在更为复杂的线性表中，例如图书馆信息管理系统，也可以利用结构体来实现

[![26fb0e666fdac5567.png](https://img.picgo.net/2023/12/14/26fb0e666fdac5567.png)](https://www.picgo.net/image/pUxyK)

## 线性表的类型定义 lnitList(&L) DestroyList(&l) ClearList(&L)

[![18ad4955072c63d96.png](https://img.picgo.net/2023/12/14/18ad4955072c63d96.png)](https://www.picgo.net/image/pbLRb)

## 线性表的类型定义 ListEmpty(l) listLength(L)

[![205144d6ae6479bbc.png](https://img.picgo.net/2023/12/14/205144d6ae6479bbc.png)](https://www.picgo.net/image/pbSnM)

## 线性表的类型定义 GetElem(L,i,&e) LocateElem(L,e,Compare())

[![3ae20023759ec7671.png](https://img.picgo.net/2023/12/14/3ae20023759ec7671.png)](https://www.picgo.net/image/pboLc)

## 线性表的类型定义 PriorElem(L,cur_e,&pre_e) NextElem(L,cur_e,&next_e)

[![4e958c137a0830791.png](https://img.picgo.net/2023/12/14/4e958c137a0830791.png)](https://www.picgo.net/image/pbWsy)

## 线性表的类型定义 Listlnsert(&L,i,e)

[![5ed2c89b59a83e026.png](https://img.picgo.net/2023/12/14/5ed2c89b59a83e026.png)](https://www.picgo.net/image/pbXPY)

## 线性表的类型定义 ListDelete(&L,i,&e) ListTraverse(&L,visited())

[![6fb806cdde9ce8772.png](https://img.picgo.net/2023/12/14/6fb806cdde9ce8772.png)](https://www.picgo.net/image/pby6C)

## 线性表的顺序表示和实现

使用顺序定义：把逻辑上相邻数据元素储存在相邻的物理单元上

这样做可以，如果知道某个元素的存储位置，进而可以反推出所有元素在内存的存储位置

公式如下

LOC(ai)=LOC(a1)+(i-1)*l

l指的是这个数据元素占据的字节数

[![71c7939fdb7b2886078f5042b619f6e8be3aac8f43165e3a.png](https://img.picgo.net/2023/12/14/71c7939fdb7b2886078f5042b619f6e8be3aac8f43165e3a.png)](https://www.picgo.net/image/pbUIl)

## 线性表的顺序表示和实现2

这是一个线性表的c语言代码，让我们来看看

[![017189901702877397095270b8942bf8f16d6433389c1465.png](https://img.picgo.net/2023/12/14/017189901702877397095270b8942bf8f16d6433389c1465.png)](https://www.picgo.net/image/p123y)

这段代码定义了两个结构体类型：Polynomial 和 SqList，并且用 typedef 为它们取了别名。

Polynomial 结构体类型包含两个成员变量：p 和 e。它们分别表示多项式的系数和指数。Polynomial 结构体类型的定义以分号结束。

SqList 结构体类型包含两个成员变量：elem 和 length。elem 是一个 Polynomial 类型的指针，用来指向一个 Polynomial 类型的数组。length 是一个整型，用来存储数组的长度。SqList 结构体类型的定义也以分号结束。

这段代码的目的是为了表示一个多项式的顺序表，即用一个数组来存储多项式的每一项。例如，一个多项式 3x^2 + 2x + 1 可以用一个 SqList 类型的变量来表示，如下：

```c
SqList poly; //因为之前使用typedef取了别名，因此可以这样简短的定义变量名！
poly.elem = (Polynomial *)malloc(sizeof(Polynomial) * 3); //为数组分配内存空间
poly.length = 3; //数组的长度为3
poly.elem[0].p = 3; //第一项的系数为3
poly.elem[0].e = 2; //第一项的指数为2
poly.elem[1].p = 2; //第二项的系数为2
poly.elem[1].e = 1; //第二项的指数为1
poly.elem[2].p = 1; //第三项的系数为1
poly.elem[2].e = 0; //第三项的指数为0
```

## 类c语言有关操作补充

这是动态内存分配的实现方法

[![599970dfe047d8811d45caabb5b4512ba6b6152c8ce49bc6.png](https://img.picgo.net/2023/12/14/599970dfe047d8811d45caabb5b4512ba6b6152c8ce49bc6.png)](https://www.picgo.net/image/p1CtY)

注意free()函数形参是指针！

而且运用此函数需要加头文件stdlib.h

下面是C++动态分配内存的实现方式

比c简单多了（小声

[![Cee4fb70c5500156f.png](https://img.picgo.net/2023/12/14/Cee4fb70c5500156f.png)](https://www.picgo.net/image/p1RqC)

## 类c语言有关操作补充2

数组的动态内存和静态内存

动态内存需要使用malloc函数，注意 数组不能这样定义 int *a;

[![48513bb870dbb56fd2fbeb673c484715996e3ea86873de2a.png](https://img.picgo.net/2023/12/15/48513bb870dbb56fd2fbeb673c484715996e3ea86873de2a.png)](https://www.picgo.net/image/p4vXA)

### 顺序表的基本操作函数具体代码

## 顺序表的初始化

[![1a9e293346e7e95ca.png](https://img.picgo.net/2023/12/15/1a9e293346e7e95ca.png)](https://www.picgo.net/image/p4gPy)

## 顺序表的销毁和清空

[![207b661502ef8c297.png](https://img.picgo.net/2023/12/15/207b661502ef8c297.png)](https://www.picgo.net/image/p4lEY)

## 顺序表的长度和线性表是否为空

[![3bd7146c7d1245ddb.png](https://img.picgo.net/2023/12/15/3bd7146c7d1245ddb.png)](https://www.picgo.net/image/p474C)

## 顺序表的取值（根据线性表数据元素的所在下标来找到数据元素）

[![47e0bf751c1183387.png](https://img.picgo.net/2023/12/15/47e0bf751c1183387.png)](https://www.picgo.net/image/p4DIk)

## 顺序表的查找（根据线性表元素确定下标）

[![5dccb0dd50695e62b.png](https://img.picgo.net/2023/12/15/5dccb0dd50695e62b.png)](https://www.picgo.net/image/p8DmL)

## 顺序表的插入

[![1e326b9e79b5177cb7ba7ab7d75d62cf07fedf6c32e94221.png](https://img.picgo.net/2023/12/18/1e326b9e79b5177cb7ba7ab7d75d62cf07fedf6c32e94221.png)](https://www.picgo.net/image/piA1A)

注意 判断是否为有效操作有以下几个要求

第一，该插入位置必须在0-n之间，不然会报错

第二，如果插入前空间满了，也会报错

## 顺序表的删除

[![219ccdc4c2e73dbb22892f5697271b3fdf8ed94e496e20a3.png](https://img.picgo.net/2023/12/18/219ccdc4c2e73dbb22892f5697271b3fdf8ed94e496e20a3.png)](https://www.picgo.net/image/pHsIi)

注意 判断是否为有效操作有以下几个要求

第一，该插入位置必须在0-n之间，不然会报错

## 小结

线性表的好处是数据在内存是连续的，知道一个数据对象内存地址可以判断出所有的

坏处是进行删减和插入等一系列操作时，需要大量计算和占用内存

并且是静态储存，不能随意的更改长度

因此，为了克服顺序表的缺点，我们引入了链表这个概念

### 链表

## 线性表的链式表现和实现

链表由数据元素由数据域和指针域组成

其中数据域负责存放数据，而指针域负责存放下一个数据元素的数据域的地址

[![5e3b6d0079bdfde970f4931c24b02f2ac55fa51010a001ad.png](https://img.picgo.net/2023/12/19/5e3b6d0079bdfde970f4931c24b02f2ac55fa51010a001ad.png)](https://www.picgo.net/image/pO9f4)

其中，链表有三种

分别是单链表，双链表，循环链表

其中单链表的结点由一个数据域和一个指针域组成

双链表则由一个数据域和两个指针域组成，其中一个指针域存储着前驱的地址，另外一个存储这后继的地址

循环链表则由最后一个结点的指针域储存着首元结点的地址

[![a4b02db871744ebe25bcc1eb103822dd11a72106a8ec7c36.png](https://img.picgo.net/2023/12/19/a4b02db871744ebe25bcc1eb103822dd11a72106a8ec7c36.png)](https://www.picgo.net/image/pOEWu)

头指针和头结点以及首元结点有什么区别？

头指针指向的地址是头结点，头结点的数据域可以为空的，也可以等于链表的长度（不包括头结点），而首元结点是链表的第一个结点

[![--798f2ef0c3b01b11.png](https://img.picgo.net/2023/12/19/--798f2ef0c3b01b11.png)](https://www.picgo.net/image/pO65j)

值得注意的是，无论带不带头结点这个链表都是成立的

下面是带与不带头结点的表示情况

[![edec25fa910f99df40e3a60119325d40838d9462f12aa03d.png](https://img.picgo.net/2023/12/19/edec25fa910f99df40e3a60119325d40838d9462f12aa03d.png)](https://www.picgo.net/image/pOalN)

思考：我们应该怎么表示链表的空表？

当有头结点时，让头结点的指针域为NULL就好了

当没有头结点时，让头指针为NULL

思考：我们设置头结点有什么好处？

[![48dc875fa852bededb29a933655ea18073e45ae341271e8f.png](https://img.picgo.net/2023/12/19/48dc875fa852bededb29a933655ea18073e45ae341271e8f.png)](https://www.picgo.net/image/pOmpf)

如果我们想要访问链表里面的数据时，我们耗费的时间复杂度是O(n)，而顺序表是O(1)，这是因为我们需要沿着指针域一路向下寻找，而顺序表可以通过下标。

## 单链表的定义和表示

下面是关于单链表的定义和表示

```c
#include <stdio.h>
#include <stdlib.h>
typedef  struct students{
    char *name; //数据域
    int *number; //数据域
    struct students *p; //指针域 
}students,*link;//跟之前的类似，students 是 struct students 的别名，同样的link为指向结构体students的指针
int main(void)
{
    link x;
    int n;
    puts("输入名字最大长度：");
    scanf("%d",&n);
    x.name=(char*)malloc(sizeof(char)*n);
    x.number=(int*)malloc(sizeof(int)*n);
    scanf("%d",&x.number);
    printf("%d",x.number);
    return 0;
}
```

当我们定义结点指针时，我们应该这样定义：students *p 而不是 link p

使用link p会导致可读性降低

下面是一个更为简洁定义链表的方式

[![9738ae5cb3d9f848fa72df3981f40a95394643f08f35f93a.png](https://img.picgo.net/2023/12/19/9738ae5cb3d9f848fa72df3981f40a95394643f08f35f93a.png)](https://www.picgo.net/image/pBNGC)

## 单链表的初始化

下面这个代码是对一个单链表的初始化

需要注意的是 L = new LNode这串代码是c++的代码 在c语言中应该这样表示 L = (LinkLisk)malloc(sizeof(LNode))

[![f78788bcb8ac3e4a9fa910016764f53a40974dd6f89140eb.png](https://img.picgo.net/2023/12/20/f78788bcb8ac3e4a9fa910016764f53a40974dd6f89140eb.png)](https://www.picgo.net/image/pAKq4)

下面是判断链表是否为空

[![b214666c3159db2a2015efd59226bdc4a16fd800af902ad4.png](https://img.picgo.net/2023/12/20/b214666c3159db2a2015efd59226bdc4a16fd800af902ad4.png)](https://www.picgo.net/image/pATuu)

## 单链表的销毁

思路： 首先我们应该定义两个指针，一个用来指向销毁的结点，而另外一个用来指向销毁结点的后继

因此我们可以写出这样的算法代码

[![df0e0ed7b521e9e27d37cd48e88525d0b98d99b897fa0801.png](https://img.picgo.net/2023/12/21/df0e0ed7b521e9e27d37cd48e88525d0b98d99b897fa0801.png)](https://www.picgo.net/image/pEuju)

## 清空链表

清空链表和上面思路类似，值得注意的是，清空链表不需要清空头指针。

下面是相关算法代码

[![40e1235e4246165aee34aa4337cb1e623785338d985581f4.png](https://img.picgo.net/2023/12/21/40e1235e4246165aee34aa4337cb1e623785338d985581f4.png)](https://www.picgo.net/image/pE9Bj)

## 求单链表的表长

思路： 我们需要一个计数器，每遍历过一个结点以后，计数器加一

下面是算法代码

[![066981f53dc43151a9e257421a2d248d9569029f19cf200f.png](https://img.picgo.net/2023/12/21/066981f53dc43151a9e257421a2d248d9569029f19cf200f.png)](https://www.picgo.net/image/paDq6)

下面是一些重要操作

[![5163b904a9d721efe0bba72ff21976c6fabcde95934a35eb.png](https://img.picgo.net/2023/12/21/5163b904a9d721efe0bba72ff21976c6fabcde95934a35eb.png)](https://www.picgo.net/image/paY9q)

## 查找单链表下标对应的数据域

思路：首先遍历链表，并且引入一个计数器，当查找的下标等于计数器的计数时，取地址得出数据域

下面是算法代码，值得注意的是，我们需要把各种情况考虑进去，例如：下标超出了链表的长度，下标是负数

[![2b37f8acb7190f2d8.png](https://img.picgo.net/2023/12/21/2b37f8acb7190f2d8.png)](https://www.picgo.net/image/paMZj)
